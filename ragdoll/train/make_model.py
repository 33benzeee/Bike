"""Writes model/humanoid.xml: 16 rigid bodies, their colliders, joints and muscles.

This file is the one source for the body. The trainer and the game both load the XML it
writes, so what he learned with is exactly what he plays with.
Axes: x forward, y left, z up. Joint signs are mirrored so the same number means the same
bend on the left and the right.
"""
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
              <geom name="forearm_{s}" type="box" pos="0 0 -0.12" size="0.037 0.034 0.115" mass="1.3"/>
              <body name="hand_{s}" pos="0 0 -0.25">
                <joint name="wrist_{s}" axis="0 1 0" range="-0.9 0.9" stiffness="6" damping="0.4" armature="0.004"/>
                <geom name="hand_{s}" type="box" pos="0 0 -0.045" size="0.036 0.026 0.055" mass="0.55" friction="1.2"/>
                <site name="palm_{s}" pos="0 0 -0.07"/>
              </body>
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
  <option timestep="0.005" integrator="implicitfast" cone="pyramidal" iterations="12" ls_iterations="12"/>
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
  </contact>
  <equality>
    <!--EQUALITY-->
  </equality>
  <actuator>
{muscles()}
  </actuator>
</mujoco>
'''

if __name__ == '__main__':
    p = os.path.join(os.path.dirname(__file__), '..', 'model', 'humanoid.xml')
    open(p, 'w').write(XML.replace('OPT_MEMORY', '2M'))
    print('wrote', os.path.normpath(p))
