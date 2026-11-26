import React from 'react';
import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig, Easing, interpolate} from 'remotion';
import {TransitionSeries, linearTiming} from '@remotion/transitions';
import {fade} from '@remotion/transitions/fade';

type Key = [frame: number, fx: number, fy: number, zoom: number];
type StoryShot = {name: string; frames: number; skip: number; w: number; h: number; keys: Key[]; rx: [number, number]; rz: [number, number]};

const SHOTS: StoryShot[] = [
  {name: 'hero', frames: 210, skip: 120, w: 1312, h: 800, rx: [38.68, 35.6], rz: [-19.15, -12.5],
    keys: [[0, 0.4218, 0.5622, 1.3756], [209, 0.636, 0.474, 1.342]]},
  {name: 'slack', frames: 600, skip: 0, w: 1400, h: 860, rx: [40, 35.3], rz: [-18, -11],
    keys: [[0, 0.46, 0.3, 2.15], [599, 0.725, 0.69, 2.072]]},
  {name: 'features', frames: 300, skip: 0, w: 1320, h: 720, rx: [42, 36], rz: [-20, -10],
    keys: [[0, 0.26, 0.42, 1.55], [299, 0.66, 0.46, 1.48]]},
];
const XFADE = 12;
const END = 96;
export const STORY_FRAMES = SHOTS.reduce((a, s) => a + s.frames, 0) + END - SHOTS.length * XFADE;

const out = Easing.bezier(0.22, 1, 0.36, 1);
const track = (frame: number, keys: Key[], i: 1 | 2 | 3) =>
  interpolate(frame, keys.map((k) => k[0]), keys.map((k) => k[i]), {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

const Shot: React.FC<{shot: StoryShot}> = ({shot}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const k = width / 3840;
  const fx = track(frame, shot.keys, 1);
  const fy = track(frame, shot.keys, 2);
  const zoom = track(frame, shot.keys, 3);
  const p = frame / (shot.frames - 1);
  const pw = width * zoom;
  const ph = pw * shot.h / shot.w;
  const n = String(Math.min(frame + shot.skip + 2, shot.frames + shot.skip - 1)).padStart(5, '0');
  const focus = 'radial-gradient(ellipse 30% 26% at ' + fx * 100 + '% ' + fy * 100 + '%, #000 30%, transparent 100%)';
  return (
    <AbsoluteFill style={{background: '#050505', perspective: 7000 * k}}>
      <AbsoluteFill style={{background: 'radial-gradient(80% 70% at 45% 40%, rgba(120,140,180,0.06), transparent 70%)'}} />
      <div
        style={{
          position: 'absolute', width: pw, height: ph,
          left: width / 2 - fx * pw, top: height * 0.52 - fy * ph,
          transformOrigin: fx * 100 + '% ' + fy * 100 + '%',
          transform: 'rotateX(' + interpolate(p, [0, 1], shot.rx) + 'deg) rotateZ(' + interpolate(p, [0, 1], shot.rz) + 'deg)',
          borderRadius: 30 * k, overflow: 'hidden',
          boxShadow: '0 0 0 ' + 2 * k + 'px rgba(255,255,255,0.08), 0 ' + 80 * k + 'px ' + 220 * k + 'px rgba(0,0,0,0.9)',
        }}
      >
        <Img src={'http://localhost:8099/story/' + shot.name + '-blur/' + n + '.jpg'} style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}} />
        <Img src={'http://localhost:8099/story/' + shot.name + '/' + n + '.png'} style={{position: 'absolute', inset: 0, width: '100%', height: '100%', maskImage: focus, WebkitMaskImage: focus}} />
        <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(125deg, rgba(170,190,230,0.07) 0%, rgba(255,255,255,0) 45%, rgba(0,0,0,0.38) 100%)'}} />
      </div>
    </AbsoluteFill>
  );
};

const EndCard: React.FC = () => {
  const frame = useCurrentFrame();
  const {width} = useVideoConfig();
  const k = width / 3840;
  return (
    <AbsoluteFill style={{background: '#050505', alignItems: 'center', justifyContent: 'center'}}>
      <Img
        src={staticFile('logo.svg')}
        style={{
          width: 640 * k,
          opacity: interpolate(frame, [6, 36], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: out}),
          scale: interpolate(frame, [6, 60], [0.97, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: out}),
          filter: 'blur(' + interpolate(frame, [6, 36], [6 * k, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: out}) + 'px)',
        }}
      />
    </AbsoluteFill>
  );
};

export const Story: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{background: '#050505'}}>
      <AbsoluteFill style={{opacity: interpolate(frame, [0, 6], [0, 1], {extrapolateRight: 'clamp'})}}>
        <TransitionSeries>
          {SHOTS.flatMap((shot, i) => [
            ...(i > 0 ? [<TransitionSeries.Transition key={'t' + i} presentation={fade()} timing={linearTiming({durationInFrames: XFADE})} />] : []),
            <TransitionSeries.Sequence key={shot.name} name={shot.name} durationInFrames={shot.frames}>
              <Shot shot={shot} />
            </TransitionSeries.Sequence>,
          ])}
          <TransitionSeries.Transition presentation={fade()} timing={linearTiming({durationInFrames: XFADE})} />
          <TransitionSeries.Sequence name="end" durationInFrames={END}>
            <EndCard />
          </TransitionSeries.Sequence>
        </TransitionSeries>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
