"""build.py archer 뒤에 한 번: 활시위를 활(wL)과 시위 가운데(x0) 두 뼈에 나눠 붙인다. python3 sculpt/archer_post.py
안 돌리면 시위가 곧은 줄로 남아 당길 때 꺾이지 않을 뿐 깨지지는 않는다. 두 번 돌려도 안전하다."""
import struct, pathlib, numpy as np
WL, X0, LEN, TIPZ = 19, 21, .66, -.14; f = pathlib.Path(__file__).resolve().parent.parent / 'mdl/archer.bin'; b = bytearray(f.read_bytes()); nv, ni = struct.unpack_from('<II', b, 4); mn = np.frombuffer(b, '<f4', 3, 12).astype(float); sz = np.frombuffer(b, '<f4', 3, 24).astype(float); q = np.frombuffer(b, '<u2', nv * 4, 36).reshape(-1, 4).copy(); o = 36 + nv * 16; si = np.frombuffer(b, np.uint8, nv * 4, o).reshape(-1, 4).copy(); sw = np.frombuffer(b, np.uint8, nv * 4, o + nv * 4).reshape(-1, 4).copy(); P = mn + q[:, :3] / 65535 * sz
m = (si[:, 0] == X0) & (sw[:, 0] == 255)
if m.sum() < 8 or np.abs(P[m][:, 0] - 2.6).max() > .02: print('이미 처리했거나 시위가 없어요'); raise SystemExit
L = P[m] - [2.6, .4, 0]; t = np.clip(np.abs(L[:, 1]) / LEN, 0, 1); P[m] = np.stack([2.6 - t, .4 + .1 * t, TIPZ * t], 1) + L; w = np.round(t * 255).astype(int); si[m] = 0; si[m, 0] = X0; si[m, 1] = WL; sw[m] = 0; sw[m, 0] = 255 - w; sw[m, 1] = w
mn = P.min(0); sz = np.maximum(P.max(0) - mn, 1e-6); q[:, :3] = np.round((P - mn) / sz * 65535); struct.pack_into('<6f', b, 12, *mn, *sz); b[36:36 + nv * 8] = q.astype('<u2').tobytes(); b[o:o + nv * 4] = si.tobytes(); b[o + nv * 4:o + nv * 8] = sw.tobytes(); f.write_bytes(b); print('시위 정점', int(m.sum()))
