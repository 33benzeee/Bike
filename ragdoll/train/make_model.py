"""Writes model/humanoid.xml: 16 rigid bodies and 20 finger bones, their colliders, joints and muscles.

This file is the one source for the body. The trainer and the game both load the XML it
writes, so what he learned with is exactly what he plays with.
Axes: x forward, y left, z up. Joint signs are mirrored so the same number means the same
bend on the left and the right.
"""
import math
import os

# name: (kp, kd, max torque Nm) -- one muscle pair per joint axis
MUSCLE = {
    'waist_yaw': (150, 6, 90), 'waist_roll': (250, 10, 160), 'waist_pitch': (250, 10, 180),
    'neck_yaw': (12, 0.8, 12), 'neck_pitch': (18, 1.0, 16),
    'hip_pitch': (200, 7, 200), 'hip_roll': (180, 7, 150), 'hip_yaw': (100, 4, 80),
    'knee': (220, 7, 220), 'ankle_pitch': (90, 3.5, 130), 'ankle_roll': (50, 2, 50),
    'shoulder_pitch': (70, 3, 70), 'shoulder_roll': (70, 3, 70), 'shoulder_yaw': (40, 1.6, 40),
    'elbow': (55, 2.2, 55),
}


def leg(s):
    y = 1 if s == 'L' else -1
    return f'''
      <body name="thigh_{s}" pos="0 {0.092*y:g} -0.04">
        <joint name="hip_yaw_{s}" axis="0 0 {y}" range="-0.7 0.8"/>
        <joint name="hip_roll_{s}" axis="{y} 0 0" range="-0.35 0.9"/>
        <joint name="hip_pitch_{s}" axis="0 1 0" range="-2.2 0.8"/>
        <geom name="thigh_{s}" type="box" pos="0 {0.004*y:g} -0.215" size="0.066 0.062 0.19" mass="7.0"/>
        <body name="shin_{s}" pos="0 0 -0.43">
          <joint name="knee_{s}" axis="0 1 0" range="0 2.5"/>
          <geom name="shin_{s}" type="box" pos="-0.004 0 -0.2" size="0.05 0.046 0.185" mass="3.2"/>
          <body name="foot_{s}" pos="0 0 -0.42">
            <joint name="ankle_pitch_{s}" axis="0 1 0" range="-0.75 0.9"/>
            <joint name="ankle_roll_{s}" axis="{y} 0 0" range="-0.45 0.45"/>
            <geom name="foot_{s}" type="box" pos="0.055 0 -0.045" size="0.128 0.05 0.03" mass="1.1" class="foot"/>
            <site name="sole_{s}" pos="0.04 0 -0.075"/>
          </body>
        </body>
      </body>'''


# The hand: a palm, four fingers and a thumb. Hanging down, the palm faces the thigh and the thumb
# points forwards. The forearm turns it (twist) and the wrist bends it both ways. Every finger has two bones and one muscle: a tendon over both joints, so a
# finger that meets something stops there with its first bone and wraps on with its tip.
# Fingers never touch each other (contype 2), only everything else.
FINGERS = ['index', 'middle', 'ring', 'little']
PALM = (0.041, 0.017, 0.039)        # half sizes
FINGER = {'index': (.030, .044, .036), 'middle': (.010, .047, .039), 'ring': (-.010, .044, .036), 'little': (-.030, .036, .030)}      # where along the palm, length of the two bones
IN = .016                           # how far the hand sits to the palm's side, so that the palm is level with the thick of the forearm
THICK, THUMB, THUMB_AT, THUMB_LEN = .0098, .0112, (.036, .004, -.012), (.042, .034)
TIP = .8                            # how much of the muscle's pull goes to the outer joint
SKIN = 'friction="2.2" solimp="0.96 0.99 0.001" priority="1"'      # firm contact, so that what he holds does not creep out of his hands
KNUCKLE = 'armature="0.0012" damping="0.012" solreflimit="0.012 1"'
CURL = {'finger': (5, .16, 4.2), 'thumb': (5, .16, 4.2), 'twist': (24, .8, 16), 'wrist': (6, .4, 12), 'bend': (22, .8, 18)}      # kp, kd, most torque (Nm)


def cross(a, b): return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])
def dot(a, b): return sum(x*y for x, y in zip(a, b))
def unit(a): l = dot(a, a) ** .5; return tuple(x / l for x in a)
def flat(a, n): k = dot(a, n); return unit(tuple(x - k * y for x, y in zip(a, n)))          # a without its part along n
def turn(a, n, t): c = cross(n, a); k = dot(n, a) * (1 - math.cos(t)); return tuple(x * math.cos(t) + y * math.sin(t) + k * z for x, y, z in zip(a, c, n))      # a turned round n
def nums(a): return ' '.join(f'{x:.4g}' for x in a)


def bone(name, joint, at, along, axis, length, r, mass, lo, hi, inner='', stiff=.12, ref=.15):
    end = tuple(length * x for x in along)
    return (f'<body name="{name}" pos="{nums(at)}"><joint name="{joint}" axis="{nums(axis)}" range="{lo} {hi}" stiffness="{stiff}" springref="{ref}" {KNUCKLE}/>'
            f'<geom name="{name}" type="capsule" fromto="0 0 0 {nums(end)}" size="{r}" mass="{mass}" {SKIN} contype="2" conaffinity="1"/>{inner}</body>')


def hand(s):
    p = -1 if s == 'L' else 1       # which way the palm faces, along y
    out = [f'''              <body name="hand_{s}" pos="0 0 -0.25">
                <joint name="wrist_{s}" axis="0 1 0" range="-1.1 0.9" armature="0.004" damping="0.1"/>
                <joint name="twist_{s}" axis="0 0 {-p}" range="-1.7 1.7" armature="0.004" damping="0.1"/>
                <joint name="bend_{s}" axis="{p} 0 0" range="-1.35 1.3" armature="0.004" damping="0.1"/>
                <geom name="hand_{s}" type="box" pos="0 {p * IN:g} -0.03" size="{nums(PALM)}" mass="0.36" {SKIN}/>
                <site name="palm_{s}" pos="0 {p * IN:g} -0.06"/>''']
    for f in FINGERS:
        x, a, b = FINGER[f]; down, ax = (0, 0, -1), (p, 0, 0)      # turning about this axis swings the tip to the palm's side
        tip = bone(f'{f}2_{s}', f'{f}2_{s}', (0, 0, -a), down, ax, b, round(THICK * .92, 5), .013, -.05, 1.75)
        out.append('                ' + bone(f'{f}_{s}', f'{f}_{s}', (x, p * (IN + .004), PALM[2] * -1 - .03 + .002), down, ax, a, THICK, .021, -.35, 1.65, tip))
    # the thumb's first joint swings it from beside the hand to in front of the palm, its second curls it
    # down over whatever lies there. The first gives way more easily, so pulling does one after the other
    d0, d1 = unit((.72, 0, -.69)), unit((.1, .97 * p, -.2)); ax = unit((.62, 0, .78)); ax = ax if p > 0 else tuple(-x for x in ax)
    full = math.acos(max(-1, min(1, dot(flat(d0, ax), flat(d1, ax))))); over = unit(flat((.1, -.35 * p, -1), d1))
    a, b = THUMB_LEN; at = (THUMB_AT[0], p * (IN + THUMB_AT[1]), THUMB_AT[2])
    tip = bone(f'thumb2_{s}', f'thumb2_{s}', tuple(a * x for x in d0), d0, turn(cross(d1, over), ax, -full), b, round(THUMB * .92, 5), .014, -.1, 1.5, stiff=.5, ref=0)
    out.append('                ' + bone(f'thumb_{s}', f'thumb_{s}', at, d0, ax, a, THUMB, .024, -.5, round(full + .1, 3), tip, stiff=.06, ref=0))
    return '\n'.join(out) + '\n              </body>'


def tendons():
    return '\n'.join(f'    <fixed name="{f}_{s}"><joint joint="{f}_{s}" coef="1"/><joint joint="{f}2_{s}" coef="{TIP}"/></fixed>' for s in 'LR' for f in FINGERS + ['thumb'])


def small_muscles():
    out = []
    for s in 'LR':
        for j in ('wrist', 'twist', 'bend'): kp, kd, tq = CURL[j]; out.append(f'    <position name="{j}_{s}" joint="{j}_{s}" kp="{kp}" kv="{kd}" forcerange="-{tq} {tq}"/>')
        for f in FINGERS + ['thumb']: kp, kd, tq = CURL['thumb' if f == 'thumb' else 'finger']; out.append(f'    <position name="{f}_{s}" tendon="{f}_{s}" kp="{kp}" kv="{kd}" forcerange="-{tq / 2:g} {tq}"/>')
    return '\n'.join(out)


def no_touch():
    return '\n'.join(f'    <exclude body1="{b}_{s}" body2="{f}{k}_{s}"/>' for s in 'LR' for f in FINGERS + ['thumb'] for b, k in (('hand', 2), ('forearm', '')))


def arm(s):
    y = 1 if s == 'L' else -1
    return f'''
          <body name="uparm_{s}" pos="0 {0.222*y:g} 0.235">
            <joint name="shoulder_pitch_{s}" axis="0 1 0" range="-3.0 1.0"/>
            <joint name="shoulder_roll_{s}" axis="{y} 0 0" range="-0.25 2.6"/>
            <joint name="shoulder_yaw_{s}" axis="0 0 {y}" range="-1.5 1.5"/>
            <geom name="uparm_{s}" type="box" pos="0 0 -0.125" size="0.045 0.04 0.14" mass="2.0"/>
            <body name="forearm_{s}" pos="0 0 -0.28">
              <joint name="elbow_{s}" axis="0 1 0" range="-2.5 0"/>
              <geom name="forearm_{s}" type="box" pos="0 0 -0.062" size="0.037 0.034 0.057" mass="0.66"/><geom name="forearm2_{s}" type="box" pos="0 0 -0.177" size="0.031 0.027 0.058" mass="0.64"/>
{hand(s)}
            </body>
          </body>'''


ORDER = (['waist_yaw', 'waist_roll', 'waist_pitch']
         + [f'{j}_L' for j in ('hip_yaw', 'hip_roll', 'hip_pitch', 'knee', 'ankle_pitch', 'ankle_roll')]
         + [f'{j}_R' for j in ('hip_yaw', 'hip_roll', 'hip_pitch', 'knee', 'ankle_pitch', 'ankle_roll')]
         + [f'{j}_L' for j in ('shoulder_pitch', 'shoulder_roll', 'shoulder_yaw', 'elbow')]
         + [f'{j}_R' for j in ('shoulder_pitch', 'shoulder_roll', 'shoulder_yaw', 'elbow')]
         + ['neck_yaw', 'neck_pitch'])


def muscles():
    out = []
    for j in ORDER:
        base = j[:-2] if j[-2:] in ('_L', '_R') else j
        kp, kd, tq = MUSCLE[base]
        out.append(f'    <position name="{j}" joint="{j}" kp="{kp}" kv="{kd}" forcerange="-{tq} {tq}"/>')
    return '\n'.join(out)


XML = f'''<mujoco model="dummy">
  <compiler angle="radian" autolimits="true"/>
  <option noslip_iterations="10" timestep="0.005" integrator="implicitfast" cone="pyramidal" iterations="25" ls_iterations="12"/>
  <size memory="OPT_MEMORY"/>
  <default>
    <joint armature="0.012" damping="0.6" solreflimit="0.02 1"/>
    <geom friction="0.9 0.02 0.002" condim="3" solref="0.012 1" solimp="0.9 0.96 0.002" contype="1" conaffinity="1"/>
    <default class="foot"><geom friction="1.0 0.02 0.002"/></default>
  </default>
  <asset>
    <!--ASSETS-->
  </asset>
  <worldbody>
    <!--LEVEL-->
    <body name="pelvis" pos="0 0 0.965">
      <freejoint name="root"/>
      <geom name="pelvis" type="box" pos="0 0 0.01" size="0.082 0.145 0.075" mass="10"/>{leg('L')}{leg('R')}
      <body name="belly" pos="0 0 0.09">
        <joint name="waist_yaw" axis="0 0 1" range="-0.8 0.8"/>
        <joint name="waist_roll" axis="1 0 0" range="-0.5 0.5"/>
        <geom name="belly" type="box" pos="0 0 0.065" size="0.072 0.112 0.07" mass="7"/>
        <body name="chest" pos="0 0 0.13">
          <joint name="waist_pitch" axis="0 1 0" range="-0.45 1.25"/>
          <geom name="chest" type="box" pos="0 0 0.155" size="0.095 0.165 0.135" mass="17"/>
          <body name="head" pos="0.005 0 0.32">
            <joint name="neck_yaw" axis="0 0 1" range="-1.2 1.2" armature="0.006"/>
            <joint name="neck_pitch" axis="0 1 0" range="-0.7 0.7" armature="0.006"/>
            <geom name="head" type="box" pos="0.012 0 0.15" size="0.088 0.078 0.11" mass="4.5"/>
          </body>{arm('L')}{arm('R')}
        </body>
      </body>
    </body>
  </worldbody>
  <contact>
    <exclude body1="pelvis" body2="chest"/>
    <exclude body1="belly" body2="thigh_L"/>
    <exclude body1="belly" body2="thigh_R"/>
    <exclude body1="thigh_L" body2="thigh_R"/>
    <exclude body1="belly" body2="uparm_L"/>
    <exclude body1="belly" body2="uparm_R"/>
{no_touch()}
  </contact>
  <tendon>
{tendons()}
  </tendon>
  <equality>
    <!--EQUALITY-->
  </equality>
  <actuator>
{muscles()}
{small_muscles()}
  </actuator>
</mujoco>
'''

if __name__ == '__main__':
    p = os.path.join(os.path.dirname(__file__), '..', 'model', 'humanoid.xml')
    box = XML.replace('OPT_MEMORY', '4M'); open(p, 'w').write(box); print('wrote', os.path.normpath(p))
    import make_round, make_wobbly      # the others have the same bones
    for name, how in (('round', make_round), ('wobbly', make_wobbly)): q = p.replace('humanoid', name); open(q, 'w').write(how.make(box)); print('wrote', os.path.normpath(q))
