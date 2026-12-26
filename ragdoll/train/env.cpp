// The gym he learns in: many copies of the dummy stepping in parallel in native MuJoCo.
//
// Nothing in here touches the body except (a) muscle targets coming from the network and
// (b) random shoves and hand loads, which are there to make life harder. There is no
// assist force, no reference motion and no gait clock.
//
// The observation built in observe() is mirrored line for line by src/senses.js.
#include <mujoco/mujoco.h>
#include <atomic>
#include <cmath>
#include <condition_variable>
#include <cstdio>
#include <cstring>
#include <functional>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

static const int NA = 23;       // muscles the network drives (all but the neck)
static const int NOBS = 128;
static const int NPRIV = 5;     // extra numbers only the critic sees in training
static const int SUB = 4;       // physics steps per decision: 200 Hz physics, 50 Hz brain
static const int NW = 40;       // reward weights
static const int NP = 24;       // curriculum parameters
static const double CDT = 0.005 * SUB;

struct Rng {
  uint64_t s;
  uint64_t next() { s ^= s << 13; s ^= s >> 7; s ^= s << 17; return s; }
  double u() { return (next() >> 11) * (1.0 / 9007199254740992.0); }
  double u(double a, double b) { return a + (b - a) * u(); }
  double n() { return sqrt(-2 * log(u() + 1e-300)) * cos(6.283185307179586 * u()); }
};

struct Grid {                    // ground height under any point, sampled once per level
  static const int N = 600;
  static constexpr double RES = 0.04;
  std::vector<float> h;
  float at(double x, double y) const {
    int i = (int)floor(x / RES + N / 2 + 0.5), j = (int)floor(y / RES + N / 2 + 0.5);
    if (i < 0 || j < 0 || i >= N || j >= N) return 0;
    return h[i * N + j];
  }
};

struct Level {
  mjModel* m; Grid g;
  double neutral[NA], scale[NA], lo[NA], hi[NA], tmax[NA + 2];
  int qadr[NA], dadr[NA];
  int bPelvis, bChest, bHead, bFoot[2], bHand[2], gFoot[2], sSole[2], sPalm[2], gHead, gChest;
  double weight, slick;            // slick: how grippy the floor is when it is an icy one, else 1
  std::vector<int> part;                 // what each body is to a fall: 1 head, 2 trunk, 3 arm, 4 leg, 0 not him
  int bDeck = -1, deckQ = 0, deckV = 0; double deckS[3];
  bool ground(int b) const { return b == 0 || b == bDeck; }
};

// The ladder for getting up: two roads from a squat to the floor, over sitting to lying on the
// back, and over hands and knees to lying on the belly. He starts somewhere along one of them,
// mostly where he manages about half the time. Only starting points: how to get up is his problem.
static const int RUNGS = 24; struct Rung { double ok = 0.5; int tries = 0; };

struct Env {
  mjData* d; int lv; Rng r;
  int rung = -1; bool scored = false;
  double cmd[5];                 // vx, vy, turn rate, crouch (m, <=0), bend (rad)
  double act[NA], act1[NA], act2[NA];
  double air[2], con[2]; bool touch[2]; double fz[2];
  double vf[3];                  // smoothed vx, vy, wz (heading frame)
  double push[3]; int pushBody, pushLeft, pushIn;
  bool armOv[2]; double armT[8], armG[8], load[2][3], drag;
  double dkA[4], dkW[4], dkF[4]; bool quick;       // the moving deck: how far, how fast, where in the swing. quick: arms jerked about by reflexes
  int t, cmdIn, lastLand; double qdPrev[NA]; double upTime; bool pupil; int low;    // pupil: this one is in the crouching class
};

struct Sim {
  int n, nthr, mode; std::vector<Level> lv; std::vector<Env> e;
  float w[NW], p[NP];
  double stat[NW]; std::mutex sm; Rung ladder[2 * RUNGS]; std::mutex lm;
  // pool
  std::vector<std::thread> th; std::mutex mu; std::condition_variable cv, cvd;
  int gen = 0, left = 0; bool quit = false; std::atomic<int> cursor{0};
  std::function<void(int, double*)> job;
};

static void yawOf(const double* q, double& c, double& s) {
  // heading: where the pelvis' forward axis points on the ground
  double x = 1 - 2 * (q[2] * q[2] + q[3] * q[3]), y = 2 * (q[1] * q[2] + q[0] * q[3]);
  double l = sqrt(x * x + y * y);
  if (l < 1e-6) { c = 1; s = 0; } else { c = x / l; s = y / l; }
}

static const double SCANX[8] = {-0.3, -0.1, 0.1, 0.25, 0.4, 0.55, 0.7, 0.9};
static const double SCANY[3] = {0.2, 0.0, -0.2};

// The deck he sometimes stands on: slides and tilts like a raft. Its motion is given, and heavy enough not to notice him.
static void moveDeck(const Level& L, Env& e, double t) {
  mjData* d = e.d; double g = t < 1.5 ? t / 1.5 : 1, gd = t < 1.5 ? 1 / 1.5 : 0; g = g * g * (3 - 2 * g); gd = t < 1.5 ? 6 * (t / 1.5) * (1 - t / 1.5) * gd : 0;
  for (int k = 0; k < 4; k++) { double s = sin(e.dkW[k] * t + e.dkF[k]), c = cos(e.dkW[k] * t + e.dkF[k]); d->qpos[L.deckQ + k] = g * e.dkA[k] * s; d->qvel[L.deckV + k] = e.dkA[k] * (g * e.dkW[k] * c + gd * s); }
}
static double groundAt(const Level& L, const mjData* d, double x, double y) {
  double z = L.g.at(x, y); if (L.bDeck < 0) return z;
  const double* p = d->xpos + 3 * L.bDeck; const double* R = d->xmat + 9 * L.bDeck; double nz = R[8]; if (nz < 0.3) return z;
  double t[3]; for (int i = 0; i < 3; i++) t[i] = p[i] + R[3 * i + 2] * L.deckS[2];
  double q = t[2] - (R[2] * (x - t[0]) + R[5] * (y - t[1])) / nz, v[3] = {x - t[0], y - t[1], q - t[2]};
  double a = R[0] * v[0] + R[3] * v[1] + R[6] * v[2], b = R[1] * v[0] + R[4] * v[1] + R[7] * v[2];
  return fabs(a) < L.deckS[0] && fabs(b) < L.deckS[1] ? fmax(z, q) : z;
}

struct Feel {                    // what he can sense about himself, all measured
  double c, s, grav[3], w[3], v[3], comv[3], foot[2][3], cap[2][2], up[3], pup[3], h, gnd, com[3];
};

static void feel(const Level& L, const Env& e, Feel& f) {
  const mjModel* m = L.m; const mjData* d = e.d;
  const double* q = d->qpos; yawOf(q + 3, f.c, f.s);
  const double* R = d->xmat + 9 * L.bPelvis;
  for (int k = 0; k < 3; k++) { f.grav[k] = -R[6 + k]; f.w[k] = d->qvel[3 + k]; }
  f.pup[0] = f.c * R[2] + f.s * R[5]; f.pup[1] = -f.s * R[2] + f.c * R[5]; f.pup[2] = R[8];
  auto H = [&](const double* a, double* o) {
    o[0] = f.c * a[0] + f.s * a[1]; o[1] = -f.s * a[0] + f.c * a[1]; o[2] = a[2]; };
  H(d->qvel, f.v);
  const double* com = d->subtree_com + 3 * L.bPelvis;
  mju_copy3(f.com, com);
  H(d->subtree_linvel + 3 * L.bPelvis, f.comv);
  f.gnd = 0;
  for (int k = 0; k < 2; k++) {
    const double* s = d->site_xpos + 3 * L.sSole[k];
    double a[3] = {s[0] - com[0], s[1] - com[1], s[2] - com[2]}; H(a, f.foot[k]);
    f.gnd += 0.5 * groundAt(L, d, s[0], s[1]);
    double w0 = sqrt(9.81 / 0.95);
    f.cap[k][0] = f.comv[0] / w0 - f.foot[k][0]; f.cap[k][1] = f.comv[1] / w0 - f.foot[k][1];
  }
  const double* C = d->xmat + 9 * L.bChest; double u[3] = {C[2], C[5], C[8]}; H(u, f.up);
  f.h = q[2] - f.gnd;
}

static double clampd(double x, double a, double b) { return x < a ? a : x > b ? b : x; }
static const double HNOM = 0.945;

static void observe(const Level& L, const Env& e, const Feel& f, float* o, float* priv, Rng* noise) {
  int k = 0; const mjData* d = e.d;
  for (int i = 0; i < 3; i++) o[k++] = f.grav[i];
  for (int i = 0; i < 3; i++) o[k++] = clampd(f.w[i] * 0.25, -5, 5);
  for (int i = 0; i < 3; i++) o[k++] = clampd(f.v[i], -8, 8);
  for (int i = 0; i < NA; i++) o[k++] = d->qpos[L.qadr[i]] - L.neutral[i];
  for (int i = 0; i < NA; i++) o[k++] = clampd(d->qvel[L.dadr[i]] * 0.05, -5, 5);
  for (int i = 0; i < NA; i++) o[k++] = e.act[i];
  o[k++] = e.cmd[0]; o[k++] = e.cmd[1]; o[k++] = e.cmd[2]; o[k++] = e.cmd[3] * 3; o[k++] = e.cmd[4];
  o[k++] = clampd(f.h - HNOM, -1.2, 1);
  for (int i = 0; i < 3; i++) o[k++] = clampd(f.comv[i], -8, 8);
  for (int j = 0; j < 2; j++) for (int i = 0; i < 3; i++) o[k++] = f.foot[j][i];
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) o[k++] = clampd(f.cap[j][i], -3, 3);
  for (int j = 0; j < 2; j++) o[k++] = clampd(e.fz[j] / L.weight, 0, 3);
  for (int i = 0; i < 3; i++) o[k++] = f.up[i];
  o[k++] = e.armOv[0]; o[k++] = e.armOv[1];
  double px = d->qpos[0], py = d->qpos[1];
  for (int a = 0; a < 8; a++) for (int b = 0; b < 3; b++) {
    double x = px + f.c * SCANX[a] - f.s * SCANY[b], y = py + f.s * SCANX[a] + f.c * SCANY[b];
    o[k++] = clampd((groundAt(L, d, x, y) - f.gnd) * 3, -2, 2);
  }
  if (noise) {
    for (int i = 0; i < 3; i++) { o[i] += 0.02 * noise->n(); o[3 + i] += 0.03 * noise->n(); o[6 + i] += 0.04 * noise->n(); }
    for (int i = 0; i < NA; i++) { o[9 + i] += 0.01 * noise->n(); o[9 + NA + i] += 0.03 * noise->n(); }
  }
  memcpy(priv, o, NOBS * sizeof(float));
  float* q = priv + NOBS;
  bool on = e.pushLeft > 0;
  q[0] = on ? (f.c * e.push[0] + f.s * e.push[1]) / 300 : 0;
  q[1] = on ? (-f.s * e.push[0] + f.c * e.push[1]) / 300 : 0;
  q[2] = on ? e.pushBody / 10.0 : 0;
  q[3] = e.load[0][2] / 50; q[4] = e.load[1][2] / 50;
}

// Curriculum parameters, set from Python
enum { P_VXMAX, P_VXMIN, P_VY, P_WZ, P_PUSH, P_CROUCH, P_BEND, P_ARM, P_LOAD, P_STAND, P_TERRAIN, P_EPLEN, P_NOISE, P_STRIDE, P_FALLH, P_STRONG, P_ACC, P_SPARE, P_LADDER, P_DRAG };

static void newCommand(const Sim& S, Env& e) {
  Rng& r = e.r; const float* p = S.p;
  e.cmdIn = (int)r.u(120, 400);
  e.cmd[0] = e.cmd[1] = e.cmd[2] = e.cmd[3] = e.cmd[4] = 0;
  if (S.mode >= 1) return;
  double k = e.pupil ? p[P_STAND] * r.u() * 1.4 : r.u();
  if (k < p[P_STAND]) {                                  // stand, maybe crouch and bend
    if (e.pupil || r.u() < 0.65) { if (r.u() < (e.pupil ? 0.65 : 0.85)) e.cmd[3] = -r.u() * p[P_CROUCH]; if (r.u() < (e.pupil ? 0.75 : 0.6)) e.cmd[4] = r.u() * p[P_BEND]; }
    if (r.u() < (e.pupil ? 0.15 : 0.5)) e.cmd[2] = r.u(-1, 1) * p[P_WZ];   // turn on the spot
  } else {
    e.cmd[0] = r.u() < 0.8 ? r.u(0.2, p[P_VXMAX]) : r.u(p[P_VXMIN], 0.3);
    if (r.u() < 0.35) e.cmd[1] = r.u(-1, 1) * p[P_VY];
    if (r.u() < 0.65) e.cmd[2] = r.u(-1, 1) * p[P_WZ] * (e.cmd[0] > 2 ? 0.6 : 1);
    if (e.pupil && e.cmd[0] > 1.3) e.cmd[0] *= 0.35;
    if (e.cmd[0] < 1.3 && (e.pupil || r.u() < 0.25)) { e.cmd[3] = -r.u() * p[P_CROUCH] * 0.75; e.cmd[4] = r.u() * p[P_BEND] * 0.4; }
  }
  if (e.pupil && e.t > 0 && r.u() < 0.3) e.cmd[0] = e.cmd[1] = e.cmd[3] = e.cmd[4] = 0;   // and up again
  { const Level& L = S.lv[e.lv]; double k = L.bDeck >= 0 ? 0.35 : L.slick < 0.12 ? 0.35 : L.slick < 0.4 ? 0.6 : 1; e.cmd[0] *= k; e.cmd[1] *= k; if (L.bDeck >= 0 && r.u() < 0.5) e.cmd[0] = e.cmd[1] = 0; if (k < 1 && fabs(e.cmd[0]) < 0.12) e.cmd[0] = 0; }
  e.low = e.pupil && (e.cmd[3] < -0.04 || e.cmd[4] > 0.1) ? 100 : 0;          // a pupil gets two seconds to get down there
  e.quick = r.u() < 0.5;
  for (int s = 0; s < 2; s++) {
    e.armOv[s] = r.u() < p[P_ARM];
    double L = r.u() < 0.6 ? r.u() * p[P_LOAD] : 0;
    e.load[s][0] = r.n() * 0.1 * L; e.load[s][1] = r.n() * 0.1 * L; e.load[s][2] = e.armOv[s] ? -L : 0;
    if (!e.armOv[s]) e.load[s][0] = e.load[s][1] = 0;
  }
  e.drag = 0;
  if (e.cmd[0] > 0.2 && r.u() < 0.15 && p[P_DRAG] > 0) { e.armOv[0] = e.armOv[1] = true; e.drag = r.u() * p[P_DRAG]; mju_zero(e.load[0], 3); mju_zero(e.load[1], 3); }   // pushing something that pushes back
  else if (e.armOv[0] && r.u() < 0.7) { e.armOv[1] = true; for (int i = 0; i < 3; i++) e.load[1][i] = e.load[0][i]; }  // both hands on one thing
}

/** height of his lowest corner */
static double lowest(const Level& L, mjData* d) {
  mj_kinematics(L.m, d); double low = 1e9;
  for (int g = 0; g < L.m->ngeom; g++) { if (!L.part[L.m->geom_bodyid[g]] || L.m->geom_type[g] != mjGEOM_BOX) continue; const double* R = d->geom_xmat + 9 * g; const double* z = L.m->geom_size + 3 * g;
    low = fmin(low, d->geom_xpos[3 * g + 2] - fabs(R[6]) * z[0] - fabs(R[7]) * z[1] - fabs(R[8]) * z[2]); }
  return low;
}

static void ladderStart(Sim& S, Env& e, double gz, double yaw) {
  const Level& L = S.lv[e.lv]; mjData* d = e.d; Rng& r = e.r; int k = 0;
  { std::lock_guard<std::mutex> g(S.lm); double best = 9; for (int i = 0; i < 14; i++) { int c = (int)(r.u() * 2 * RUNGS) % (2 * RUNGS); double w = fabs(S.ladder[c].ok - 0.4) + 0.25 * r.u(); if (w < best) { best = w; k = c; } } }
  e.rung = k; bool front = k >= RUNGS; double u = 2.0 * (k % RUNGS + r.u()) / RUNGS, side = r.u() < 0.5 ? 1 : -1, split = front ? r.u(0, 0.8) : r.u(0, 0.25);
  //                 lean  hip   knee  ankle waist sh.p  elbow
  static const double G[2][3][7] = {{{0.3, -1.8, 2.2, -0.7, 0.1, -0.6, -0.4}, {-0.2, -2.1, 2.1, 0.2, 0.3, -0.5, -0.4}, {-1.5, -0.3, 0.5, 0.2, 0, 0, -0.3}},
                                    {{0.3, -1.8, 2.2, -0.7, 0.1, -0.6, -0.4}, {1.3, -1.5, 1.6, 0.7, 0, -1.4, -0.2}, {1.55, 0, 0.1, 0.8, 0, -0.7, -1.8}}};
  auto at = [&](double u, int c) { u = clampd(u, 0, 1.999); int a = (int)u; double f = u - a; const auto& T = G[front]; return T[a][c] * (1 - f) + T[a + 1][c] * f; };
  double lean = at(u, 0) + r.n() * 0.1, roll = r.n() * 0.12;
  double qy[4] = {cos(yaw / 2), 0, 0, sin(yaw / 2)}, qp[4] = {cos(lean / 2), 0, sin(lean / 2), 0}, qr[4] = {cos(roll / 2), sin(roll / 2), 0, 0}, t[4]; mju_mulQuat(t, qy, qp); mju_mulQuat(d->qpos + 3, t, qr);
  double sd = r.u(0.05, 0.25);
  for (int i = 0; i < NA; i++) {
    double q = L.neutral[i]; int leg = i >= 3 && i < 15 ? (i - 3) / 6 : -1, arm = i >= 15 ? (i - 15) / 4 : -1;
    double w = leg >= 0 ? u + side * (leg ? 1 : -1) * split * 0.5 : u; if (leg >= 0 && u < 1 && front) w = clampd(w, 0, 1); int j = leg >= 0 ? (i - 3) % 6 : -1;     // one knee may be down while the other foot is planted
    if (i == 2) q = at(u, 4);
    if (j == 2) q = at(w, 1) + (at(w, 0) - lean); if (j == 3) q = at(w, 2); if (j == 4) q = at(w, 3);
    if (arm >= 0) { int a = (i - 15) % 4; if (a == 0) q = at(u, 5) + r.n() * 0.3; if (a == 3) q = at(u, 6); }
    d->qpos[L.qadr[i]] = clampd(q + r.n() * sd, L.lo[i], L.hi[i]);
  }
  double low = lowest(L, d);                             // set him down so that his lowest corner touches the ground
  d->qpos[2] += gz + 0.01 - low;
  for (int i = 0; i < 6; i++) d->qvel[i] = r.n() * 0.25;
}

/** How did the attempt go? */
static void score(Sim& S, Env& e, bool ok) {
  if (e.scored) return; e.scored = true;
  if (e.rung >= 0) { std::lock_guard<std::mutex> g(S.lm); Rung& R = S.ladder[e.rung]; R.tries++; R.ok += (ok ? 1 - R.ok : -R.ok) * 0.03; }
}

static void place(Sim& S, Env& e) {
  const Level& L = S.lv[e.lv]; mjData* d = e.d; Rng& r = e.r;
  mj_resetData(L.m, d);
  double x = r.u(-8, 8), y = r.u(-8, 8), yaw = r.u(-M_PI, M_PI);
  double gz = 0;
  if (L.bDeck >= 0) {
    x = r.u(-1.2, 1.2); y = r.u(-1.2, 1.2); double hard = r.u();
    for (int k = 0; k < 4; k++) { e.dkW[k] = 6.2832 * r.u(0.15, 0.7); e.dkF[k] = r.u(-M_PI, M_PI); e.dkA[k] = (k < 2 ? fmin(0.5, 1.6 / (e.dkW[k] * e.dkW[k])) : 0.2) * hard * r.u(); }
    moveDeck(L, e, 0); mj_kinematics(L.m, d); gz = d->xpos[3 * L.bDeck + 2] + L.deckS[2];
  }
  double rim = S.mode == 2 ? 0.9 : 0.2; for (double a = -rim; a <= rim + 0.01; a += 0.1) for (double b = -rim; b <= rim + 0.01; b += 0.1) gz = fmax(gz, L.g.at(x + a, y + b));
  d->qpos[0] = x; d->qpos[1] = y;
  for (int i = 0; i < NA; i++) d->qpos[L.qadr[i]] = L.neutral[i];
  if (S.mode == 0) {
    d->qpos[2] = gz + HNOM + 0.015;
    double roll = r.n() * 0.04, pitch = r.n() * 0.05;
    double qy[4] = {cos(yaw / 2), 0, 0, sin(yaw / 2)}, qp[4] = {cos(pitch / 2), sin(roll / 2), sin(pitch / 2), 0}, q[4];
    mju_mulQuat(q, qy, qp); mju_normalize4(q); mju_copy4(d->qpos + 3, q);
    for (int i = 0; i < NA; i++) {
      d->qpos[L.qadr[i]] = clampd(L.neutral[i] + r.n() * 0.12, L.lo[i], L.hi[i]);
      d->qvel[L.dadr[i]] = r.n() * 0.4;
    }
    double sp = r.u() < 0.4 ? r.u(0, 1.2) : 0;
    d->qvel[0] = sp * cos(yaw) + r.n() * 0.15; d->qvel[1] = sp * sin(yaw) + r.n() * 0.15;
    for (int i = 3; i < 6; i++) d->qvel[i] = r.n() * 0.2;
  } else if (S.mode == 2) {                               // on his way down: tipping over, knocked flying, or stepping into nothing
    double k = r.u(), dir = r.u(-M_PI, M_PI), tilt = k < 0.5 ? r.u(0.25, 1.2) : r.u(0, 1.6), q[4];     // dir: which way he is going, seen from himself
    double qy[4] = {cos(yaw / 2), 0, 0, sin(yaw / 2)}, qt[4] = {cos(tilt / 2), -sin(tilt / 2) * sin(dir), sin(tilt / 2) * cos(dir), 0}; mju_mulQuat(q, qy, qt); mju_copy4(d->qpos + 3, q);
    d->qpos[2] = gz + (k < 0.5 ? 0.95 * cos(tilt * 0.9) + 0.12 : k < 0.8 ? r.u(0.8, 1.5) : r.u(1.4, 1.2 + S.p[P_FALLH]));
    double v = k < 0.5 ? r.u(0.3, 2.8) : r.u(0, 4.5), wd = dir + yaw + (k < 0.5 ? r.n() * 0.3 : 0), spin = k < 0.5 ? r.u(0.5, 3.5) : r.u(-3, 5);
    d->qvel[0] = v * cos(wd); d->qvel[1] = v * sin(wd); d->qvel[2] = k < 0.5 ? -r.u(0, 1.8) : r.u(-2, 1.5);
    d->qvel[3] = -spin * sin(dir) + r.n() * 0.7; d->qvel[4] = spin * cos(dir) + r.n() * 0.7; d->qvel[5] = r.n() * 1.2;
    double sd = r.u(0.1, 0.5); for (int i = 0; i < NA; i++) { d->qpos[L.qadr[i]] = clampd(L.neutral[i] + r.n() * sd * (i >= 15 ? 1.6 : 1), L.lo[i], L.hi[i]); d->qvel[L.dadr[i]] = r.n(); }
    d->qpos[2] += fmax(0, gz + 0.004 - lowest(L, d));
  } else {                                                // a random heap: dropped, tumbling or part-way up
    double k = r.u(), q[4]; e.scored = false; e.rung = -1;
    if (r.u() < S.p[P_LADDER]) { ladderStart(S, e, gz, yaw); goto placed; }
    if (k < S.p[P_SPARE]) {                               // somewhere between a deep squat and standing, feet on the floor
      double kn = r.u(0.3, 2.4), al = fmin(kn * r.u(0.35, 0.55), 0.7), th = kn - al, lean = r.u(0, 0.7), z = 0.42 * cos(al) + 0.43 * cos(th) + 0.04 * cos(lean) + 0.075;
      double qy[4] = {cos(yaw / 2), 0, 0, sin(yaw / 2)}, qt[4] = {cos(lean / 2), 0, sin(lean / 2), 0};
      mju_mulQuat(q, qy, qt); d->qpos[2] = gz + z + 0.01;
      for (int i = 0; i < NA; i++) {
        double t = L.neutral[i];
        if (i == 5 || i == 11) t = -th - lean; if (i == 6 || i == 12) t = kn; if (i == 7 || i == 13) t = -al;
        if (i == 15 || i == 19) t = r.u(-1.2, 0.2);
        d->qpos[L.qadr[i]] = clampd(t + r.n() * 0.12, L.lo[i], L.hi[i]);
      }
    } else if (k < 0.82) {
      for (int i = 0; i < 4; i++) q[i] = r.n();
      mju_normalize4(q);
      d->qpos[2] = gz + r.u(0.35, S.p[P_FALLH]);
      for (int i = 0; i < NA; i++) {
        double t = r.u() < 0.5 ? r.u(L.lo[i], L.hi[i]) : L.neutral[i] + r.n() * 0.4;
        d->qpos[L.qadr[i]] = clampd(t, L.lo[i], L.hi[i]);
      }
    } else {
      double tilt = r.u(0.5, 1.3), dir = r.u(-M_PI, M_PI);
      double qy[4] = {cos(yaw / 2), 0, 0, sin(yaw / 2)}, qt[4] = {cos(tilt / 2), sin(tilt / 2) * cos(dir), sin(tilt / 2) * sin(dir), 0};
      mju_mulQuat(q, qy, qt); d->qpos[2] = gz + r.u(0.6, 0.95);
      for (int i = 0; i < NA; i++) d->qpos[L.qadr[i]] = clampd(L.neutral[i] + r.n() * 0.3, L.lo[i], L.hi[i]);
    }
    mju_copy4(d->qpos + 3, q);
    for (int i = 0; i < 6; i++) d->qvel[i] = r.n() * (i < 3 ? 0.8 : 1.2) * (k < S.p[P_SPARE] ? 0.25 : 1);
    placed:;
  }
  for (int i = 0; i < NA; i++) { e.act[i] = e.act1[i] = e.act2[i] = 0; e.qdPrev[i] = d->qvel[L.dadr[i]]; d->ctrl[i] = d->qpos[L.qadr[i]]; }
  for (int i = 0; i < 8; i++) e.armT[i] = e.armG[i] = L.neutral[15 + i];
  for (int k = 0; k < 2; k++) { e.air[k] = e.con[k] = 0; e.touch[k] = true; e.fz[k] = 0.5 * L.weight; }
  e.vf[0] = e.vf[1] = e.vf[2] = 0; e.pushLeft = 0; e.pushIn = (int)r.u(50, 300); e.t = 0; e.upTime = 0; e.lastLand = -1;
  e.armOv[0] = e.armOv[1] = false; memset(e.load, 0, sizeof e.load); e.drag = 0;
  newCommand(S, e);
  if (S.mode == 0 && (e.cmd[3] < -0.04 || e.cmd[4] > 0.1) && r.u() < (e.pupil ? 0.85 : 0.6)) {
    e.low = 1;
    // asked to be low: sometimes start low, balanced over the feet, so he finds out what that is worth
    double z = HNOM + e.cmd[3], pl = 0.4 * e.cmd[4], wp = 0.6 * e.cmd[4], best = 1e9, A = 0, T = 0;
    for (double al = 0; al < 0.72; al += 0.02) {
      double th = acos(clampd((z - 0.115 - 0.42 * cos(al)) / 0.43, -0.2, 1)), x = 0.42 * sin(al) - 0.43 * sin(th) + 0.7 * (0.12 * sin(pl) + 0.26 * sin(pl + wp));
      if (fabs(x - 0.03) < best) { best = fabs(x - 0.03); A = al; T = th; }
    }
    double qy[4] = {cos(yaw / 2), 0, 0, sin(yaw / 2)}, qt[4] = {cos(pl / 2), 0, sin(pl / 2), 0}, q[4]; mju_mulQuat(q, qy, qt); mju_copy4(d->qpos + 3, q); mju_zero(d->qvel, 6);
    d->qpos[2] = gz + z + 0.012;
    for (int i = 0; i < NA; i++) { double t = L.neutral[i]; if (i == 5 || i == 11) t = -T - pl; if (i == 6 || i == 12) t = A + T; if (i == 7 || i == 13) t = -A; if (i == 2) t = wp;
      d->qpos[L.qadr[i]] = clampd(t + r.n() * 0.05, L.lo[i], L.hi[i]); d->ctrl[i] = d->qpos[L.qadr[i]]; e.act[i] = e.act1[i] = e.act2[i] = (d->qpos[L.qadr[i]] - L.neutral[i]) / L.scale[i]; }
  }
  if (S.mode >= 1) { e.fz[0] = e.fz[1] = 0; e.touch[0] = e.touch[1] = false; }
  mj_kinematics(L.m, d); mj_comPos(L.m, d); mj_comVel(L.m, d); mj_subtreeVel(L.m, d);
}

static void stepOne(Sim& S, int i, const float* a, float* obs, float* priv, float* rew, uint8_t* done, uint8_t* tout, double* st) {
  Env& e = S.e[i]; Level& L = S.lv[e.lv]; const mjModel* m = L.m; mjData* d = e.d; Rng& r = e.r; const float* p = S.p;
  for (int k = 0; k < NA; k++) { e.act2[k] = e.act1[k]; e.act1[k] = e.act[k]; e.act[k] = clampd(a[k], -6, 6); }

  // arms sometimes belong to someone else (reaching, carrying): the legs must cope
  for (int s = 0; s < 2; s++) if (e.armOv[s]) for (int k = 0; k < 4; k++) {
    int j = s * 4 + k, q = 15 + j;
    if (e.quick) { if (r.u() < 0.012) e.armG[j] = clampd(k == 0 ? r.u(-2.8, 0.8) : k == 1 ? r.u(-0.25, 2.2) : k == 2 ? r.u(-1.4, 1.4) : r.u(-2.4, 0), L.lo[q], L.hi[q]); }
    else if (r.u() < 0.02) e.armG[j] = clampd(k == 0 ? r.u(-2.0, 0.3) : k == 1 ? r.u(-0.1, 0.9) : k == 2 ? r.u(-0.7, 0.7) : r.u(-1.9, 0), L.lo[q], L.hi[q]);
    { double q = e.quick ? 0.22 : 0.08; e.armT[j] += clampd(e.armG[j] - e.armT[j], -q, q); }
    e.act[q] = (e.armT[j] - L.neutral[q]) / L.scale[q];
  }
  for (int k = 0; k < NA; k++) d->ctrl[k] = clampd(L.neutral[k] + L.scale[k] * e.act[k], L.lo[k] - 0.3, L.hi[k] + 0.3);
  d->ctrl[NA] = d->ctrl[NA + 1] = 0;

  if (--e.pushIn <= 0 && p[P_PUSH] > 0) {
    static const int NB = 4; int bs[NB] = {L.bChest, L.bPelvis, L.bChest, L.bHead};
    e.pushBody = bs[(int)(r.u() * NB) % NB]; e.pushLeft = r.u() < 0.65 ? (int)r.u(3, 12) : (int)r.u(12, 40);
    double J = r.u(0.15, 1) * p[P_PUSH] * (e.pushBody == L.bHead ? 0.4 : 1), an = r.u(-M_PI, M_PI), F = J / (e.pushLeft * CDT);
    e.push[0] = F * cos(an); e.push[1] = F * sin(an); e.push[2] = F * r.u(-0.2, 0.2);
    e.pushIn = (int)r.u(100, 350);
  }
  mju_zero(d->xfrc_applied, 6 * m->nbody);
  if (e.pushLeft > 0) { e.pushLeft--; mju_copy3(d->xfrc_applied + 6 * e.pushBody, e.push); }
  for (int s = 0; s < 2; s++) if (e.armOv[s]) {
    mju_addTo3(d->xfrc_applied + 6 * L.bHand[s], e.load[s]);
    if (e.drag > 0) { const double* H = d->xmat + 9 * L.bPelvis; double k = -0.5 * e.drag * tanh(e.vf[0] / 0.2) / fmax(0.3, hypot(H[0], H[3])); d->xfrc_applied[6 * L.bHand[s]] += k * H[0]; d->xfrc_applied[6 * L.bHand[s] + 1] += k * H[3]; }
  }

  double tq2 = 0, pw = 0, fpk[2] = {0, 0}, J[5] = {0, 0, 0, 0, 0}; bool bodyHit = false;
  for (int k = 0; k < SUB; k++) {
    if (L.bDeck >= 0) moveDeck(L, e, (e.t * SUB + k) * 0.005);
    mj_step(m, d);
    double f[2] = {0, 0};
    for (int c = 0; c < d->ncon; c++) {
      const mjContact& C = d->contact[c]; if (C.efc_address < 0) continue;
      int g1 = C.geom[0], g2 = C.geom[1]; double fr[6];
      int foot = g2 == L.gFoot[0] || g1 == L.gFoot[0] ? 0 : g2 == L.gFoot[1] || g1 == L.gFoot[1] ? 1 : -1;
      bool world = L.ground(m->geom_bodyid[g1]) || L.ground(m->geom_bodyid[g2]);
      if (S.mode == 2) { int o1 = L.part[m->geom_bodyid[g1]], o2 = L.part[m->geom_bodyid[g2]]; if (!o1 != !o2) { mj_contactForce(m, d, c, fr); J[o1 + o2] += fr[0] * 0.005; if (foot >= 0) f[foot] += fr[0]; else bodyHit = true; } }
      else if (foot >= 0 && world) { mj_contactForce(m, d, c, fr); f[foot] += fr[0]; }
      else if (world) bodyHit = true;
    }
    for (int s = 0; s < 2; s++) { fpk[s] = fmax(fpk[s], f[s]); e.fz[s] = f[s]; }
    for (int j = 0; j < NA; j++) { double t = d->actuator_force[j]; double u = t / L.tmax[j]; tq2 += u * u / SUB; pw += fabs(t * d->qvel[L.dadr[j]]) / SUB; }
  }
  if (!(fabs(d->qpos[2]) < 50) || !(fabs(d->qvel[0]) < 200)) { place(S, e); rew[i] = 0; done[i] = 1; tout[i] = 0; Feel f; feel(L, e, f); observe(L, e, f, obs + i * NOBS, priv + i * (NOBS + NPRIV), nullptr); return; }
  mj_kinematics(m, d); mj_comPos(m, d); mj_comVel(m, d); mj_subtreeVel(m, d);
  Feel f; feel(L, e, f);
  e.t++;

  bool first[2]; double airBefore[2];
  for (int s = 0; s < 2; s++) {
    bool t = fpk[s] > 5; first[s] = t && !e.touch[s]; airBefore[s] = e.air[s];
    if (t) { e.con[s] += CDT; e.air[s] = 0; } else { e.air[s] += CDT; e.con[s] = 0; }
    e.touch[s] = t;
  }
  double wzw = d->cvel[6 * L.bPelvis + 2];
  double fa = CDT / 0.2; e.vf[0] += fa * (f.comv[0] - e.vf[0]); e.vf[1] += fa * (f.comv[1] - e.vf[1]); e.vf[2] += fa * (wzw - e.vf[2]);

  double R[NW]; for (int k = 0; k < NW; k++) R[k] = 0;
  const float* W = S.w; bool fall = false, quit = false, late = false;
  double sp = sqrt(e.cmd[0] * e.cmd[0] + e.cmd[1] * e.cmd[1]); bool moving = sp > 0.12 || fabs(e.cmd[2]) > 0.15;
  double ar = 0, ar2 = 0, acc = 0, lim = 0, qv2 = 0;
  for (int k = 0; k < NA; k++) {
    if (k >= 15 && e.armOv[(k - 15) / 4]) continue;
    double x = e.act[k] - e.act1[k], y = e.act[k] - 2 * e.act1[k] + e.act2[k]; ar += x * x; ar2 += y * y;
    double qd = d->qvel[L.dadr[k]], z = (qd - e.qdPrev[k]) / CDT; acc += z * z; qv2 += qd * qd;
    double q = d->qpos[L.qadr[k]], mg = 0.04 * (L.hi[k] - L.lo[k]); lim += fmax(0, q - L.hi[k] + mg) + fmax(0, L.lo[k] + mg - q);
  }
  for (int k = 0; k < NA; k++) e.qdPrev[k] = d->qvel[L.dadr[k]];

  if (S.mode == 2) {                                      // fall well: spend the speed on arms and legs, not on the head
    double v = mju_norm3(f.comv), down = f.comv[2]; R[0] = 1; R[1] = J[1] / 3 + (J[1] / 8) * (J[1] / 8); R[2] = pow(fmax(0, J[2] - 12) / 14, 1.5); R[4] = pow(fmax(0, J[1] + J[2] + J[3] + J[4] - 24) / 40, 1.5);
    if (J[2] > 12 || J[1] > 2) e.upTime = 1;              // the trunk has landed
    R[3] = !e.upTime && J[3] > 0.6 && down < -0.2; R[5] = exp(-2 * v * v - 0.01 * qv2); double hh = d->xpos[3 * L.bHead + 2] - groundAt(L, d, d->xpos[3 * L.bHead], d->xpos[3 * L.bHead + 1]); R[6] = v > 0.6 ? exp(-fmax(0, hh - 0.05) / 0.12) : 0;      // head down near the floor while he is still moving
    double w = mju_norm3(f.w); R[7] = fmax(0, w - 6);
  } else if (S.mode == 0) {
    double dx = e.cmd[0] - e.vf[0], dy = e.cmd[1] - e.vf[1], dw = e.cmd[2] - e.vf[2];
    R[0] = exp(-(dx * dx + dy * dy) / (0.12 + 0.06 * sp * sp));
    R[1] = 0.5 * exp(-dw * dw / 0.2) + 0.5 * fmax(0, 1 - fabs(dw) / 2);
    if (sp > 0.12) R[27] = clampd((e.vf[0] * e.cmd[0] + e.vf[1] * e.cmd[1]) / (sp * sp), -1, 1);   // any headway counts
    R[2] = 1;
    double hT = HNOM + e.cmd[3] - 0.05 * clampd(sp - 1.5, 0, 1.5) / 1.5, dh = f.h - hT;
    R[3] = 0.5 * exp(-dh * dh / 0.004) + 0.5 * fmax(0, 1 - fabs(dh) / 0.4);            // sharp near the mark, but warmer all the way in
    double lean = e.cmd[4] + 0.07 * clampd(e.cmd[0] - 1.0, 0, 2), ex = f.up[0] - sin(lean), ey = f.up[1], ez = f.up[2] - cos(lean);
    double e2 = ex * ex + ey * ey + ez * ez; R[4] = 0.5 * exp(-e2 / 0.06) + 0.5 * fmax(0, 1 - sqrt(e2));
    int nt = e.touch[0] + e.touch[1];
    if (moving) {                                        // one foot at a time, for a decent while
      double mode = 1e9, want = p[P_STRIDE] - 0.06 * clampd(sp - 1, 0, 2), longest = fmax(e.air[0], e.air[1]);
      for (int s = 0; s < 2; s++) mode = fmin(mode, e.touch[s] ? e.con[s] : e.air[s]);
      if (nt == 1) R[5] = longest < 0.7 ? fmin(mode, want) / want : 0;
      else if (nt == 2) R[5] = -0.5 * clampd((fmin(e.con[0], e.con[1]) - 0.15) / 0.3, 0, 1);              // both feet down is a pause, not a walk
      else if (nt == 0 && sp > 1.8) R[5] = longest < 0.6 && fmin(e.air[0], e.air[1]) < 0.16 ? 0.8 : 0;   // running may leave the ground
      for (int s = 0; s < 2; s++) if (first[s]) R[28] += (fmin(airBefore[s], want) - 0.24) / CDT;          // each landing: was that a real step or a patter?
      for (int s = 0; s < 2; s++) if (first[s]) { if (e.lastLand == s) R[29] += 1 / CDT; e.lastLand = s; }  // same foot twice running is a limp
    } else { R[6] = nt == 2; e.lastLand = -1; }
    for (int s = 0; s < 2; s++) {
      double vel[6]; mj_objectVelocity(m, d, mjOBJ_SITE, L.sSole[s], vel, 0);
      double v2 = vel[3] * vel[3] + vel[4] * vel[4]; const double* sp0 = d->site_xpos + 3 * L.sSole[s]; const double* M = d->xmat + 9 * L.bFoot[s];
      double clr = sp0[2] - groundAt(L, d, sp0[0], sp0[1]);
      if (e.touch[s]) R[7] += fmin(v2, 4); else R[8] += pow(fmin(0, clr - (0.075 + 0.02 * sp)), 2) * fmin(sqrt(v2), 3) * 100;
      double fx = f.c * M[0] + f.s * M[3], fy = -f.s * M[0] + f.c * M[3]; double toe = atan2(fy, fx) * (s ? -1 : 1) - 0.08;
      R[10] += toe * toe + (e.touch[s] ? 1 - M[8] : 0.3 * (1 - M[8]));
      R[20] += pow(clampd(fpk[s] / L.weight - (1.7 + 0.35 * sp), 0, 3), 2);
    }
    double wob = hypot(0.5 * (f.cap[0][0] + f.cap[1][0]) - e.cmd[0] / 3.2, 0.5 * (f.cap[0][1] + f.cap[1][1]) - e.cmd[1] / 3.2); wob = clampd((wob - 0.12) / 0.2, 0, 1);
    double gap = f.foot[0][1] - f.foot[1][1];
    R[9] = pow(fmax(0, 0.17 - gap), 2) * 40 + pow(fmax(0, gap - 0.32), 2) * 10;
    if (!moving) { double sx = f.foot[0][0] - f.foot[1][0]; R[9] += sx * sx * 2; }
    auto dev = [&](int k) { double z = d->qpos[L.qadr[k]] - L.neutral[k]; return z * z; };
    R[16] = dev(3) + dev(4) + dev(9) + dev(10);
    double still = moving ? 1 : 2.5;
    for (int s = 0; s < 2; s++) if (!e.armOv[s]) { int b = 15 + 4 * s; R[17] += still * (1 - 0.9 * wob) * (0.25 * dev(b) + 1.5 * dev(b + 1) + dev(b + 2) + 0.4 * dev(b + 3)); }
    R[18] = (1 - 0.7 * wob) * (0.5 * dev(0) + 1.5 * dev(1) + (e.cmd[4] > 0.05 ? 0.1 : 1) * dev(2));
    const double* am = d->subtree_angmom + 3 * L.bPelvis; R[21] = (1 - 0.8 * wob) * (am[0] * am[0] + am[1] * am[1] + 3 * am[2] * am[2]) / 100;
    R[22] = f.v[2] * f.v[2] + 0.1 * (f.w[0] * f.w[0] + f.w[1] * f.w[1]);
    const double* H = d->xmat + 9 * L.bPelvis; R[24] = 1 - H[8];
    if (!moving) R[25] = qv2 * 0.05 + f.comv[0] * f.comv[0] + f.comv[1] * f.comv[1];
    // a crouching lesson: he starts low, and popping back up against the order ends it
    if (e.low > 1) e.low--;
    else if (e.low && (dh > clampd(-0.5 * e.cmd[3], 0.035, 0.09) || e2 > (e.cmd[4] > 0.1 ? 0.03 + 0.12 * e.cmd[4] * e.cmd[4] : 0.2))) quit = true;
    fall = f.up[2] < 0.25 || f.h < 0.4 || f.pup[2] < 0.15;    // same bar whatever the order: a crouch must survive being told to stand
  } else {
    // Getting up. No poses: paid for how high the head is, for being the right way up,
    // and, once standing, for standing still like a person.
    double hh = d->xpos[3 * L.bHead + 2] - L.g.at(d->xpos[3 * L.bHead], d->xpos[3 * L.bHead + 1]);   // neck height, 1.48 standing
    double k = clampd(hh / 1.45, 0, 1);
    R[0] = k; R[1] = k * k * k;
    double ph = clampd(f.h / 0.92, 0, 1);
    R[2] = (0.5 + 0.5 * f.up[2]) * (0.15 + 0.85 * ph);
    R[3] = (0.5 + 0.5 * f.pup[2]) * (0.15 + 0.85 * ph);            // sitting comfortably must not pay
    double under = 0; for (int s = 0; s < 2; s++) { double x = f.foot[s][0], y = f.foot[s][1]; under += 0.5 * exp(-(x * x + y * y) / 0.3); }
    R[4] = (0.35 + 0.65 * ph) * under * (e.touch[0] || e.touch[1] ? 1 : 0.3); R[10] = 0.5 * ph + 0.5 * ph * ph;
    bool up = f.h > 0.84 && f.up[2] > 0.9 && f.pup[2] > 0.88 && e.touch[0] && e.touch[1];
    if (up) {
      double z = 0; for (int j = 0; j < NA; j++) { double q = d->qpos[L.qadr[j]] - L.neutral[j]; z += q * q; }
      R[5] = 1; R[6] = exp(-z / 1.2); R[7] = exp(-2 * (f.comv[0] * f.comv[0] + f.comv[1] * f.comv[1]) - 0.02 * qv2);
      double gap = f.foot[0][1] - f.foot[1][1], sx = f.foot[0][0] - f.foot[1][0]; R[8] = exp(-(gap - 0.2) * (gap - 0.2) / 0.02 - sx * sx / 0.03);
      e.upTime += CDT;
    } else e.upTime = fmax(0, e.upTime - 3 * CDT);                  // a wobble is not a fall
    if (S.p[P_LADDER] > 0) {                                       // up within five seconds: on to something harder
      if (e.upTime > 0.4) { score(S, e, true); if (e.upTime > 1.2 && r.u() < 0.05) late = true; }
      else if (e.t > 250 && e.upTime == 0) { if (!e.scored) { score(S, e, false); late = e.rung >= 0; } }
    }
    for (int s = 0; s < 2; s++) R[20] += pow(fmax(0, fpk[s] / L.weight - 1.8), 2);
    R[21] = pow(fmax(0, mju_norm3(f.v) - 0.8), 2) + pow(fmax(0, mju_norm3(f.comv) - 0.8), 2);   // no leaping about
    R[24] = !bodyHit && !e.touch[0] && !e.touch[1]; R[25] = f.h < 0.75 && !e.touch[0] && !e.touch[1];
    R[22] = 0.1 * (f.w[0] * f.w[0] + f.w[1] * f.w[1] + f.w[2] * f.w[2]);
    double sw = pow(fmax(0, f.foot[1][1] - f.foot[0][1]), 1); R[9] = sw;   // crossed legs
    for (int j = 3; j < 15; j++) if (j == 3 || j == 4 || j == 9 || j == 10) { double z = d->qpos[L.qadr[j]] - L.neutral[j]; R[16] += z * z; }
  }
  R[11] = ar; R[12] = ar2; R[13] = tq2; R[14] = acc * 1e-4; R[15] = lim; R[19] = pw * 1e-3; R[26] = qv2 * 0.01; R[23] = fall;
  late = late || e.t >= (int)p[P_EPLEN];
  double sum = 0; for (int k = 0; k < NW; k++) { double x = W[k] * R[k]; if (k != 23) sum += x * CDT; st[k] += R[k]; }
  if (S.mode != 2) sum = fmax(sum, 0) + W[23] * R[23];                    // never so miserable that falling over is a way out
  rew[i] = (float)sum; done[i] = fall || quit; tout[i] = late && !fall && !quit;
  st[NW - 1] += fall; st[NW - 2] += late; st[NW - 3] += (S.mode >= 1 && e.upTime > 0.5); st[NW - 4] += moving; if (late) st[NW - 5] += e.upTime > 0.5; if (S.mode == 0) { st[NW - 3] += quit; st[NW - 5] += e.low == 1; }
  if (moving) { st[NW - 6] += fabs(e.cmd[0] - e.vf[0]); }
  if (fall || quit || late) {
    if (S.p[P_TERRAIN] >= 0 && r.u() < 0.3) { int nl = (int)S.lv.size(); int k = (int)(r.u() * nl); (void)k; }
    place(S, e); feel(L, e, f);
  } else if (--e.cmdIn <= 0) newCommand(S, e);
  observe(L, e, f, obs + i * NOBS, priv + i * (NOBS + NPRIV), p[P_NOISE] > 0 ? &r : nullptr);
}

static void runPool(Sim& S, std::function<void(int, double*)> f) {
  { std::lock_guard<std::mutex> g(S.mu); S.job = std::move(f); S.cursor = 0; S.left = S.nthr; S.gen++; }
  S.cv.notify_all();
  std::unique_lock<std::mutex> g(S.mu); S.cvd.wait(g, [&] { return S.left == 0; });
}
static void worker(Sim* S) {
  int seen = 0;
  for (;;) {
    { std::unique_lock<std::mutex> g(S->mu); S->cv.wait(g, [&] { return S->quit || S->gen != seen; }); if (S->quit) return; seen = S->gen; }
    double st[NW] = {0};
    for (;;) { int a = S->cursor.fetch_add(16); if (a >= S->n) break; for (int i = a; i < a + 16 && i < S->n; i++) S->job(i, st); }
    { std::lock_guard<std::mutex> g(S->mu); for (int k = 0; k < NW; k++) S->stat[k] += st[k]; if (--S->left == 0) S->cvd.notify_all(); }
  }
}

extern "C" {
Sim* env_new(int n, int nthr, int mode, const char* const* xml, int nx, const double* neutral, const double* scale, uint64_t seed) {
  Sim* S = new Sim(); S->n = n; S->nthr = nthr; S->mode = mode; S->lv.resize(nx);
  memset(S->w, 0, sizeof S->w); memset(S->p, 0, sizeof S->p); memset(S->stat, 0, sizeof S->stat);
  for (int k = 0; k < nx; k++) {
    char err[1000] = ""; Level& L = S->lv[k]; L.m = mj_loadModel(xml[k], nullptr);
    if (!L.m) { fprintf(stderr, "%s\n", err); return nullptr; }
    mjModel* m = L.m; auto id = [&](int t, const char* s) { int r = mj_name2id(m, t, s); if (r < 0) fprintf(stderr, "missing %s\n", s); return r; };
    L.bPelvis = id(mjOBJ_BODY, "pelvis"); L.bChest = id(mjOBJ_BODY, "chest"); L.bHead = id(mjOBJ_BODY, "head");
    const char* sd[2] = {"L", "R"};
    for (int s = 0; s < 2; s++) {
      std::string z = sd[s]; L.bFoot[s] = id(mjOBJ_BODY, ("foot_" + z).c_str()); L.bHand[s] = id(mjOBJ_BODY, ("hand_" + z).c_str());
      L.gFoot[s] = id(mjOBJ_GEOM, ("foot_" + z).c_str()); L.sSole[s] = id(mjOBJ_SITE, ("sole_" + z).c_str()); L.sPalm[s] = id(mjOBJ_SITE, ("palm_" + z).c_str());
    }
    for (int i = 0; i < NA; i++) {
      int j = m->actuator_trnid[2 * i]; L.qadr[i] = m->jnt_qposadr[j]; L.dadr[i] = m->jnt_dofadr[j];
      L.lo[i] = m->jnt_range[2 * j]; L.hi[i] = m->jnt_range[2 * j + 1]; L.tmax[i] = m->actuator_forcerange[2 * i + 1]; L.neutral[i] = neutral[i]; L.scale[i] = scale[i];
    }
    L.weight = m->body_subtreemass[L.bPelvis] * 9.81;
    L.bDeck = mj_name2id(m, mjOBJ_BODY, "deck"); if (L.bDeck >= 0) { int j = m->body_jntadr[L.bDeck]; L.deckQ = m->jnt_qposadr[j]; L.deckV = m->jnt_dofadr[j]; mju_copy3(L.deckS, m->geom_size + 3 * m->body_geomadr[L.bDeck]); }
    L.part.assign(m->nbody, 0); { const char* N[] = {"head", "chest", "belly", "pelvis", "uparm", "forearm", "hand", "thigh", "shin", "foot"}; const int K[] = {1, 2, 2, 2, 3, 3, 3, 4, 4, 4}; for (int b = 1; b < m->nbody; b++) for (int k = 0; k < 10; k++) if (!strncmp(mj_id2name(m, mjOBJ_BODY, b), N[k], strlen(N[k]))) L.part[b] = K[k]; }
    { int g = mj_name2id(m, mjOBJ_GEOM, "floor"); L.slick = g >= 0 && m->geom_priority[g] > 0 ? m->geom_friction[3 * g] : 1; }
    mjData* d = mj_makeData(m); d->qpos[2] = 50; mj_forward(m, d);
    L.g.h.assign(Grid::N * Grid::N, 0);
    if (m->body_geomnum[0] > 1) for (int i = 0; i < Grid::N; i++) for (int j = 0; j < Grid::N; j++) {
      double o[3] = {(i - Grid::N / 2) * Grid::RES, (j - Grid::N / 2) * Grid::RES, 10}, v[3] = {0, 0, -1}; int g;
      double z = mj_ray(m, d, o, v, nullptr, 1, L.bPelvis, &g, nullptr); L.g.h[i * Grid::N + j] = z < 0 ? 0 : 10 - z;
    }
    mj_deleteData(d);
  }
  S->e.resize(n);
  for (int i = 0; i < n; i++) { Env& e = S->e[i]; e.lv = i % nx; e.low = 0; e.pupil = (i / nx) % 10 < 2; e.r.s = (seed + 1) * 0x9E3779B97F4A7C15ull ^ (uint64_t)(i + 1) * 0xBF58476D1CE4E5B9ull; for (int k = 0; k < 8; k++) e.r.next(); e.d = mj_makeData(S->lv[e.lv].m); }
  for (int i = 0; i < nthr; i++) S->th.emplace_back(worker, S);
  return S;
}
void env_param(Sim* S, const float* w, const float* p) { memcpy(S->w, w, sizeof S->w); memcpy(S->p, p, sizeof S->p); }
void env_reset(Sim* S, float* obs, float* priv, int stagger) {
  runPool(*S, [=](int i, double*) { Env& e = S->e[i]; place(*S, e); if (stagger) e.t = (int)e.r.u(0, S->p[P_EPLEN]); Feel f; feel(S->lv[e.lv], e, f); observe(S->lv[e.lv], e, f, obs + i * NOBS, priv + i * (NOBS + NPRIV), nullptr); });
}
void env_step(Sim* S, const float* a, float* obs, float* priv, float* rew, uint8_t* done, uint8_t* tout) {
  runPool(*S, [=](int i, double* st) { stepOne(*S, i, a + i * NA, obs, priv, rew, done, tout, st); });
}
void env_stats(Sim* S, double* o) { memcpy(o, S->stat, sizeof S->stat); memset(S->stat, 0, sizeof S->stat); }
// for tests and for watching
void env_cmd(Sim* S, int i, const double* c, int hold) { Env& e = S->e[i]; memcpy(e.cmd, c, sizeof e.cmd); e.cmdIn = hold; e.armOv[0] = e.armOv[1] = false; memset(e.load, 0, sizeof e.load); e.drag = 0; }
void env_ladder(Sim* S, double* o) { std::lock_guard<std::mutex> g(S->lm); for (int i = 0; i < 2 * RUNGS; i++) o[i] = S->ladder[i].ok; }   // how often he makes it, rung by rung
int env_rung(Sim* S, int i) { return S->e[i].rung; }
int env_nq(Sim* S) { return S->lv[0].m->nq; }
void env_qpos(Sim* S, int i, double* q) { mju_copy(q, S->e[i].d->qpos, S->lv[0].m->nq); }
void env_pose(Sim* S, int i, const double* q, const double* v, const double* x, const double* y, float* obs) {
  Env& e = S->e[i]; Level& L = S->lv[e.lv]; place(*S, e); mju_copy(e.d->qpos, q, L.m->nq); mju_copy(e.d->qvel, v, L.m->nv);
  memcpy(e.cmd, x, 5 * sizeof(double)); for (int k = 0; k < NA; k++) e.act[k] = y[k]; e.fz[0] = y[NA]; e.fz[1] = y[NA + 1]; e.armOv[0] = e.armOv[1] = false; memset(e.load, 0, sizeof e.load); e.drag = 0;
  mj_kinematics(L.m, e.d); mj_comPos(L.m, e.d); mj_comVel(L.m, e.d); mj_subtreeVel(L.m, e.d); Feel f; feel(L, e, f);
  std::vector<float> pr(NOBS + NPRIV); observe(L, e, f, obs, pr.data(), nullptr);
}
}
