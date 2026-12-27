import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router';
import { MotionConfig } from 'framer-motion';
import { LandingPage } from './pages/LandingPage';

export function renderLandingHtml(): string {
  return renderToString(
    <MotionConfig reducedMotion="user">
      <StaticRouter location="/">
        <LandingPage />
      </StaticRouter>
    </MotionConfig>
  );
}
