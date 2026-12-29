"""배경음악: 받은 곡을 게임용으로 바꾼다. python3 tools/make_bgm.py <곡이 있는 폴더>
반복 곡은 앞뒤에 이어지는 부분을 덧대어(mp3 앞 여백 때문에) 어디서 돌아도 끊기지 않게 한다. 한 번만 트는 곡은 끝을 서서히 줄인다.
크기(LUFS)는 한 값으로만 맞춘다. 결과: snd/bgm_<이름>.mp3 와 snd/table.json 의 music"""
import json, os, re, subprocess, sys, numpy as np
OUT = os.path.join(os.path.dirname(__file__), '..', 'snd'); SR = 48000; PRE, POST = .15, .30
# 이름: (파일, 크기 LUFS, 반복)
BGM = dict(title=('01_Title_CrownOfAsh-loop.ogg', -16, 1), camp=('02_Village_Hearthlight-loop.ogg', -17, 1), ch1=('03_Chapter1_IronHunt-loop.ogg', -15.5, 1), ch2=('04_Chapter2_WolfGate-loop.ogg', -15.5, 1), ch3=('05_Chapter3_BlackLancers-loop.ogg', -16, 1),
           tower1=('06_Tower_EndlessAscent-loop.ogg', -16, 1), tower2=('10_Explore_AshCrypt-loop.ogg', -16, 1), tower3=('11_Chase_ChainBridge-loop.ogg', -16, 1), boss=('07_Boss_EmberVault-loop.ogg', -15.5, 1), final=('08_FinalBoss_EclipseThrone-loop.ogg', -15, 1),
           clear1=('09_Clear_03.wav', -16, 0), clear2=('12_Intro_01.wav', -16, 0), clear3=('13_Ambush_02.wav', -16, 0))
raw = ['-f', 'f32le', '-ar', str(SR), '-ac', '2']
def main(src):
    tb = json.load(open(f'{OUT}/table.json')); tb['music'] = {}
    for n, (f, goal, loop) in BGM.items():
        x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{src}/{f}', '-map', '0:a', *raw, '-'], capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).copy(); N = len(x)
        I = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', subprocess.run(['ffmpeg', '-hide_banner', *raw, '-i', '-', '-af', 'ebur128', '-f', 'null', '-'], input=x.tobytes(), capture_output=True).stderr.decode())[-1]); g = min(10 ** ((goal - I) / 20), .89 / np.abs(x).max()); x *= g; a, b = int(PRE * SR), int(POST * SR)
        if loop: y = np.concatenate([x[-a:], x, x[:b]])
        else: k = int(2.5 * SR); x[-k:] *= (np.cos(np.linspace(0, np.pi, k)) * .5 + .5)[:, None]; e = int(.005 * SR); x[:e] *= np.linspace(0, 1, e)[:, None]; y = np.concatenate([np.zeros((a, 2), np.float32), x, np.zeros((b, 2), np.float32)])
        p = f'{OUT}/bgm_{n}.mp3'; subprocess.run(['ffmpeg', '-v', 'error', '-y', *raw, '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '44100', '-compression_level', '0', '-joint_stereo', '1', p], input=y.astype('<f4').tobytes(), check=True)
        tb['music'][n] = {'f': f'bgm_{n}.mp3', 'pre': PRE, 'len': round(N / SR, 6), **({} if loop else {'once': 1})}; print(f'{n:7} {N / SR:6.2f}초 {I:6.1f} → {I + 20 * np.log10(g):.1f} LUFS  {os.path.getsize(p) // 1024}KB  {f}')
    json.dump(tb, open(f'{OUT}/table.json', 'w'), separators=(',', ':'))
main(sys.argv[1])
