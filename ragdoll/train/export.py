"""checkpoint .npz -> the small binary the game loads.   python train/export.py runs/walk/last.npz model/walk.bin"""
import sys, numpy as np
z = np.load(sys.argv[1]); n = len([f for f in z.files if f.startswith('pi_W')])
Ws = [z[f'pi_W{i}'] for i in range(n)]; sizes = [Ws[0].shape[0]] + [w.shape[1] for w in Ws]
out = [np.array([len(sizes)] + sizes, np.int32).tobytes(), z['on'].astype('<f4').tobytes()]
for i in range(n): out += [Ws[i].T.astype('<f4').tobytes(), z[f'pi_b{i}'].astype('<f4').tobytes()]
open(sys.argv[2], 'wb').write(b''.join(out)); print(sizes, sum(map(len, out)) // 1024, 'KB')
