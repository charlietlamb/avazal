import { useMutation } from "@tanstack/react-query";
import {
  googleGlyph,
  googleMonoGlyph,
} from "@/components/icon/glyphs/auth-glyphs";
import { Icon } from "@/components/icon/icon";
import { AuthButton } from "@/features/auth/auth-button";
import { AFTER_SIGN_IN } from "@/features/auth/use-send-magic-link";
import { googleSignInMutation } from "@/queries/auth-queries";

const MARK = {
  primary: { glyph: googleMonoGlyph, size: 14 },
  outline: { glyph: googleGlyph, size: 16 },
} as const;

export function GoogleButton({
  variant,
}: {
  readonly variant: keyof typeof MARK;
}) {
  const signIn = useMutation({
    ...googleSignInMutation(),
    onSuccess: ({ url }) => window.location.assign(url),
  });

  return (
    <AuthButton
      disabled={signIn.isPending}
      onClick={() => signIn.mutate(AFTER_SIGN_IN)}
      variant={variant}
    >
      <Icon glyph={MARK[variant].glyph} size={MARK[variant].size} />
      Continue with Google
    </AuthButton>
  );
}
