import type { ImgHTMLAttributes } from 'react';

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & {
  alt: string;
};

/** `public/logo.png` → `dist/logo.png`; usa `BASE_URL` relativo para que funcione con `file://` en Electron. */
const LOGO_SRC = `${import.meta.env.BASE_URL}logo.png`;

export function KioskCompanyLogo({ alt, className, ...rest }: Props) {
  return <img src={LOGO_SRC} alt={alt} className={className} {...rest} />;
}
