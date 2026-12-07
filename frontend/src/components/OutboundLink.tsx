import type { MouseEventHandler, ReactNode } from "react";

import { safeHttpUrl } from "@/lib/safe-url";

type Props = {
  href: string;
  className?: string;
  children: ReactNode;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
};

/** External article or owner link. Drops the href when the URL is not public http(s). */
export function OutboundLink({ href, className, children, onClick }: Props) {
  const safe = safeHttpUrl(href);
  if (!safe) {
    return <span className={className}>{children}</span>;
  }
  return (
    <a href={safe} target="_blank" rel="noopener noreferrer" className={className} onClick={onClick}>
      {children}
    </a>
  );
}
