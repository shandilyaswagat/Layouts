import type { MouseEvent, ReactNode } from "react";

type Props = {
  to: string;
  navigate: (to: string) => void;
  className?: string;
  current?: boolean;
  children: ReactNode;
};

/** Internal link. Falls back to normal navigation for modified clicks. */
export function Link({ to, navigate, className, children, current }: Props) {
  function onClick(e: MouseEvent<HTMLAnchorElement>) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigate(to);
  }

  return (
    <a href={to} aria-current={current ? "page" : undefined} className={className} onClick={onClick}>
      {children}
    </a>
  );
}
