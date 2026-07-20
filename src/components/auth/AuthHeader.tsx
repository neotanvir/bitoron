interface AuthHeaderProps {
  title: string;
  subtitle?: string;
}

export default function AuthHeader({ title, subtitle }: AuthHeaderProps) {
  return (
    <div className="mb-6 flex flex-col gap-1 text-center">
      <h1 className="text-xl font-bold text-ink-900">{title}</h1>
      {subtitle && <p className="text-sm text-ink-500">{subtitle}</p>}
    </div>
  );
}
