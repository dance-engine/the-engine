import { guidesHome } from '@/lib/access';
import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { appName } from './shared';

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      url: guidesHome,
      title: (
        <>
          <img
            src="/dance-engine-logo-wide.png"
            alt={appName}
            width={188}
            height={16}
            className="hidden md:block"
          />
          <img
            src="/logo-light.png"
            alt="Dance Engine"
            width={26}
            height={24}
            className="md:hidden dark:invert"
          />
          <span className="md:hidden">Docs</span>
        </>
      ),
    },
  };
}
