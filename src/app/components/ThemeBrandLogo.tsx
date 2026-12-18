export function ThemeBrandLogo({ className, alt }: { className: string; alt: string }) {
  return (
    <span className="theme-brand-logo-lockup">
      <span className={`theme-brand-logo-crop ${className}-crop`}>
        <img className={`${className} theme-brand-logo-image theme-brand-logo-image-light`} src="/brand-workspace-transparent.webp" alt={alt} />
        <img className={`${className} theme-brand-logo-image theme-brand-logo-image-dark`} src="/brand-signin.webp" alt={alt} />
      </span>
    </span>
  );
}
