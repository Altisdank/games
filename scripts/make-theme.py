# Makes assets/audio/game/theme.mp3, the music of the ending: a music box in A minor that finds its way to C, and runs down.
# Run: python3 scripts/make-theme.py   (needs fluidsynth, ffmpeg, the sound font FluidR3_GM (MIT licence), and mido, numpy, scipy)
# Seconds are the theme's own; it begins 14 s into the ending, so the C at bar 13 falls together with the card.
import mido, pathlib, subprocess, random, re, tempfile, numpy as np
from scipy.io import wavfile
from scipy.signal import fftconvolve, butter, sosfilt
M=tempfile.mkdtemp()+'/'; OUT=pathlib.Path(__file__).resolve().parent.parent/'assets/audio/game/theme.mp3'; SF='/usr/share/sounds/sf2/FluidR3_GM.sf2'; SR=48000
N={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def p(s): return s if isinstance(s,int) else 12*(int(s[-1])+1)+N[s[0]]+s.count('#')-s.count('b')
class Part:
    def __init__(s,prog,gain=1,pan=0,wet=.35,drum=False): s.prog,s.gain,s.pan,s.wet,s.drum=prog,gain,pan,wet,drum; s.n=[]; s.x=[]
    def note(s,t,d,n,v=80,loose=.012): s.n.append((max(0,t+random.gauss(0,loose)),d,p(n),int(max(1,min(127,v+random.gauss(0,3))))))
    def chord(s,t,d,ns,v=80,loose=.02):
        for n in ns: s.note(t,d,n,v,loose)
    def swell(s,*pts): s.x+=pts           # (seconds, 0..1) lines of loudness
    def render(s,dur,name):
        ev=[]
        for t,d,n,v in s.n: ev+=[(t,1,('note_on',n,v)),(t+d,0,('note_off',n,0))]
        if s.x:
            xs=sorted(s.x); g=np.arange(0,dur,.05); ys=np.interp(g,[a for a,_ in xs],[b for _,b in xs]); last=-1
            for t,y in zip(g,ys):
                c=int(127*max(0,min(1,y))**.6)
                if c!=last: ev.append((t,-1,('cc',11,c))); last=c
        ev.sort(key=lambda e:(e[0],e[1])); f=mido.MidiFile(ticks_per_beat=1000); tr=mido.MidiTrack(); f.tracks.append(tr); tr.append(mido.MetaMessage('set_tempo',tempo=1000000)); ch=9 if s.drum else 0
        if not s.drum: tr.append(mido.Message('program_change',program=s.prog,channel=0))
        now=0
        for t,_,e in ev:
            k=round(t*1000); dt=k-now; now=k
            tr.append(mido.Message('control_change',control=e[1],value=e[2],channel=ch,time=dt) if e[0]=='cc' else mido.Message(e[0],note=e[1],velocity=e[2],channel=ch,time=dt))
        tr.append(mido.MetaMessage('end_of_track',time=max(0,round(dur*1000)-now))); f.save(M+name+'.mid')
        subprocess.run(['fluidsynth','-ni','-q','-R','0','-C','0','-g','0.6','-r',str(SR),'-F',M+name+'.wav',SF,M+name+'.mid'],check=True,capture_output=True)
        x=wavfile.read(M+name+'.wav')[1].astype(np.float64)/32768; L=int(dur*SR); x=np.pad(x,((0,max(0,L-len(x))),(0,0)))[:L]
        a=(s.pan+1)*np.pi/4; return x*np.array([np.cos(a),np.sin(a)])*1.414*s.gain
def hall(sec=3.6,seed=5):
    r=np.random.default_rng(seed); n=int(sec*SR); t=np.arange(n)/SR; out=np.zeros((n,2))
    for lo,hi,rt in ((90,500,sec),(500,2500,sec*.8),(2500,8000,sec*.4)):
        out+=sosfilt(butter(2,[lo,hi],'band',fs=SR,output='sos'),r.normal(size=(n,2)),axis=0)*np.exp(-6.9*t/rt)[:,None]
    pre=int(.028*SR); out=np.vstack([np.zeros((pre,2)),out]); return out/np.sqrt((out**2).sum(0))
def mix(parts,dur,name,fade=3):
    dry=np.zeros((int(dur*SR),2)); wet=dry.copy()
    for i,q in enumerate(parts): x=q.render(dur,f'_{name}{i}'); dry+=x; wet+=x*q.wet
    y=dry+fftconvolve(wet,hall(),axes=0)[:len(dry)]; y=sosfilt(butter(2,32,'high',fs=SR,output='sos'),y,axis=0); f=int(fade*SR); y[-f:]*=(np.linspace(1,0,f)**1.5)[:,None]
    y*=.9/np.abs(y).max(); wavfile.write(M+name+'-raw.wav',SR,(y*32767).astype(np.int16))
    j=subprocess.run(['ffmpeg','-hide_banner','-i',M+name+'-raw.wav','-af','ebur128','-f','null','-'],capture_output=True,text=True).stderr; I=float(re.findall(r'I:\s+(-?[\d.]+) LUFS',j)[-1])
    subprocess.run(['ffmpeg','-v','error','-y','-i',M+name+'-raw.wav','-af',f'volume={-18-I}dB,alimiter=limit=0.8:level=0','-ar',str(SR),M+name+'.wav'],check=True); print(name,'was',I)
def mel(part,bar,t0,score,v=80,leg=1.03):     # "E5:2 D5:1 | ..." in beats
    b=bar[1]; k=0
    for tok in score.replace('|',' ').split():
        n,d=tok.split(':'); d=float(d)
        if n!='-': part.note(t0+k*b,d*b*leg,n,v)
        k+=d
def box():
    random.seed(2); B=2.25; b=.75; bar=(B,b); D=60
    mb,bo,st,ce,pn,ch,gl=[Part(*a) for a in ((10,1.0,-.1,.45),(10,.5,.2,.5),(49,.6,-.15,.5),(42,.75,.3,.45),(0,.55,.1,.5),(52,.45,0,.7),(8,.4,-.3,.6))]
    H=['Am','Em','F','C','Dm','Am','E','E','F','G','C','F','G','C','G','Am','Em','F','C','Dm','G','C']
    V={'Am':['A2','A3','C4','E4'],'Em':['E2','G3','B3','E4'],'F':['F2','A3','C4','F4'],'C':['C2','G3','C4','E4'],'Dm':['D2','A3','D4','F4'],'E':['E2','G#3','B3','E4'],'G':['G2','G3','B3','D4']}
    slow=lambda x: x if x<17*B else 17*B+(x-17*B)*(1+.045*(x-17*B))   # the spring runs down
    S='E5:2 A5:1 | G5:2 E5:1 | F5:1 A5:1 C6:1 | G5:3 | F5:2 D5:1 | E5:2 C5:1 | B4:1 E5:1 G#5:1 | B5:3 | A5:1.5 G5:.5 A5:1 | B5:1.5 A5:.5 B5:1 | C6:2 G5:1 | A5:1 G5:1 F5:1 | D5:1 G5:1 F5:1 | E5:3 | D5:2 G5:1 | C5:2 E5:1 | B4:2 G5:1 | A5:1 G5:1 F5:1 | E5:2 G5:1 | F5:1 E5:1 D5:1 | B4:2 D5:1 | C5:3'
    k=0
    for tok in S.replace('|',' ').split():
        n,d=tok.split(':'); t=slow(k*b); mb.note(t,2.5,p(n)+12,84,.006); k+=float(d)
        if 8*3<=k-float(d)<14*3: ce.note(t,float(d)*b*1.04,p(n)-12,84)
    for i,h in enumerate(H):
        c=V[h]; t=i*B
        for j in range(3): bo.note(slow(t+j*b),2,p(c[1+(j%3)])+12,58,.006)
        if 8<=i<17:
            for j in range(6): gl.note(t+j*b/2,1.2,p(c[1+[0,1,2,1,2,0][j]])+24,38)
        if 3<=i<=18: st.chord(t,B*1.08,c[1:],70); st.note(t,B*1.08,c[0],88); st.note(t,B*1.08,p(c[0])+12,75)
        if 7<=i<=14: ch.chord(t,B*1.08,[p(x)+12 for x in c[1:]],66)
        if i>=8 and i<20: pn.note(slow(t),2.4,c[0],60); pn.note(slow(t),2.4,p(c[0])+12,50)
    st.swell((3*B,.1),(7*B,.55),(8*B,.8),(13*B,1),(15*B,.7),(19*B,0)); ch.swell((7*B,.05),(10*B,.8),(13*B,1),(15*B,0)); ce.swell((8*B,.7),(13*B,1),(14.2*B,.3))
    mix([mb,bo,st,ce,pn,ch,gl],D,'B')
box(); subprocess.run(['ffmpeg','-v','error','-y','-i',M+'B.wav','-t','58','-c:a','libmp3lame','-b:a','112k','-map_metadata','-1',str(OUT)],check=True)
