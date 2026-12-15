import { useEffect, useRef, useState } from 'react';
import { advanceProgress, clamp, phaseStep } from './simulation';
export function useSimulation() {
  const [progress,setProgress] = useState(.02);
  const [playing,setPlaying] = useState(true);
  const [bpm,setBpm] = useState(75);
  const [speed,setSpeed] = useState(1);
  // The canvas reads the same time without waiting for a React commit.
  const progressRef = useRef(progress);
  const last = useRef<number | null>(null);
  const publish = (next: number) => {
    progressRef.current = next;
    setProgress(next);
  };
  useEffect(()=>{
    last.current = null;
    if(!playing) return;
    let frame = 0;
    const animate = (now: number) => {
      if(!document.hidden) {
        // Capture elapsed time before updating last. React may defer an updater
        // until after this callback, when reading last would give a zero delta.
        if(last.current !== null) {
          const elapsed = Math.min((now-last.current)/1000,.1);
          publish(advanceProgress(progressRef.current,elapsed,bpm,speed));
        }
        last.current=now;
      } else last.current=null;
      frame=requestAnimationFrame(animate);
    };
    const visibility = ()=>{last.current=null;};
    document.addEventListener('visibilitychange',visibility);
    frame=requestAnimationFrame(animate);
    return ()=>{cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',visibility);};
  },[playing,bpm,speed]);
  const seek = (p: number)=>{setPlaying(false);publish(clamp(p));};
  return {progress,progressRef,playing,bpm,speed,setSpeed,setBpm,setPlaying,seek,step:(d:number)=>seek(phaseStep(progressRef.current,bpm,d)),reset:()=>{seek(0);setBpm(75);setSpeed(1);}};
}
