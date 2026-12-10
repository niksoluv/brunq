import MuiLink from "@mui/material/Link";

export interface ExternalLinkProps {
  /** Already-validated public https destination (never an API/credential URL). */
  href: string;
  children: React.ReactNode;
  ariaLabel?: string;
  /** Optional license-link test hook (`data-license-url`). */
  dataLicenseUrl?: string;
}

/**
 * External link atom (005 contracts/plant-imagery-ui.md §2): a real, visible
 * link that opens a new tab with `noopener noreferrer`. Used for the provider
 * plant page and the image license; the caller supplies only validated public
 * destinations.
 */
export function ExternalLink(props: ExternalLinkProps): React.ReactElement {
  return (
    <MuiLink
      href={props.href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={props.ariaLabel}
      data-external="true"
      data-license-url={props.dataLicenseUrl}
    >
      {props.children}
    </MuiLink>
  );
}
