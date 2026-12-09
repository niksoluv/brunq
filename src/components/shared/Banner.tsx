import React from "react";

export type BannerKind = "error" | "warning" | "info";

export function Banner(props: {
  kind: BannerKind;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className={`banner banner-${props.kind}`} role="status">
      {props.children}
    </div>
  );
}
