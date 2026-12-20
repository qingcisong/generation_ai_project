# 生成占位用的铃声和哭声。有真正的录音后，直接用同名文件替换 public/cry.mp3。
import numpy as np, subprocess, wave
from scipy.signal import iirpeak, lfilter
SR=44100; R=np.random.default_rng(7)
def save(x,name):
    x=(x/np.abs(x).max()*.8*32767).astype('<i2')
    w=wave.open('/tmp/a.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(x.tobytes()); w.close()
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i','/tmp/a.wav','-b:a','96k','public/'+name],check=True)
# 铃声：原创的短旋律，3.2 秒一轮
ring=np.zeros(int(3.2*SR))
for i,f in enumerate([659,784,988,784,659,784,1175,988]):
    s=int(i*.2*SR); t=np.arange(int(.7*SR))/SR; n=(np.sin(2*np.pi*f*t)+.35*np.sin(2*np.pi*f*3.93*t)*np.exp(-t*22))*np.exp(-t*6)*np.minimum(1,t/.004); ring[s:s+len(n)]+=n
save(ring,'ringtone.mp3')
# 哭声：一口气一口气，音高先升后降，中间有吸气
out=[]; T=0
while T<24:
    d=R.uniform(.7,1.5); n=int(d*SR); u=np.linspace(0,1,n)
    f=R.uniform(400,480)*(.82+.38*np.sin(np.pi*u**.6))*(1+.012*np.sin(2*np.pi*6.5*u*d+R.uniform(0,6)))*(1+np.interp(np.arange(n),np.arange(0,n+900,900),R.normal(0,.008,len(np.arange(0,n+900,900)))))
    ph=2*np.pi*np.cumsum(f)/SR; src=sum(np.sin(k*ph)/k**.8 for k in range(1,16))+R.normal(0,.25,n)
    y=.25*src
    for hz,q,g in ((1150,4,2.2),(2100,6,1.1),(3300,7,1.0)):
        b,a=iirpeak(hz,q,fs=SR); y=y+g*lfilter(b,a,src)
    env=np.minimum(1,u*d/.07)*np.minimum(1,(1-u)*d/.22)*R.uniform(.75,1); out.append(y*env)
    g=R.uniform(.28,.5); m=int(g*SR); v=np.linspace(0,1,m); b,a=iirpeak(1700,1.5,fs=SR); out.append(lfilter(b,a,R.normal(0,1,m))*np.sin(np.pi*v)**2*.5); T+=d+g
save(np.concatenate(out),'cry.mp3')
