interface SocialLoginButtonsProps {
  className?: string;
}

const providers = ["Google", "Facebook"];

/**
 * Social sign-in buttons — UI only. No OAuth is wired up; these are
 * placeholders for a future Better Auth / NextAuth provider integration.
 */
export default function SocialLoginButtons({ className = "" }: SocialLoginButtonsProps) {
  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <div className="flex items-center gap-3">
        <span className="h-px flex-1 bg-gray-100" />
        <span className="text-xs font-medium text-ink-400">or continue with</span>
        <span className="h-px flex-1 bg-gray-100" />
      </div>

      <div className="grid grid-cols-2 gap-3">
        {providers.map((provider) => (
          <button
            key={provider}
            type="button"
            className="flex h-11 items-center justify-center gap-2 rounded-full border border-gray-200 text-sm font-semibold text-ink-700 transition-colors hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            {provider}
          </button>
        ))}
      </div>
    </div>
  );
}
