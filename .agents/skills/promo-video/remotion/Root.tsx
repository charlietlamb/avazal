import React from 'react';
import {Composition} from 'remotion';
import {Story, STORY_FRAMES} from './Story';

export const Root: React.FC = () => (
  <>
    <Composition id="story-1440" component={Story} durationInFrames={STORY_FRAMES} fps={60} width={2560} height={1440} />
    <Composition id="story-4k" component={Story} durationInFrames={STORY_FRAMES} fps={60} width={3840} height={2160} />
  </>
);
