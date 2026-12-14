import MuiLink from "@mui/material/Link";

export interface NavLinkProps {
  /** Internal hash-route destination (e.g. "#/plants"). */
  href: string;
  children: React.ReactNode;
  ariaLabel?: string;
}

/**
 * Internal link atom (007 UX-12): a plain hash anchor to another app route.
 * The hash router (browser-back) stays in charge; unlike ExternalLink this
 * never opens a new tab and carries no provider destination.
 */
export function NavLink(props: NavLinkProps): React.ReactElement {
  return (
    <MuiLink
      href={props.href}
      aria-label={props.ariaLabel}
      data-internal="true"
    >
      {props.children}
    </MuiLink>
  );
}
