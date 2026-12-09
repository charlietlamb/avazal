const STAFF_EMAIL = /^[^\s@]+@avazal\.com$/i;

export const isStaff = (user: {
  readonly email: string;
  readonly emailVerified: boolean;
}) => user.emailVerified && STAFF_EMAIL.test(user.email);
