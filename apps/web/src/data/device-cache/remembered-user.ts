const REMEMBERED_USER = "avazal:device-user";

export const rememberedUser = () => {
  try {
    return localStorage.getItem(REMEMBERED_USER);
  } catch {
    return null;
  }
};

export const rememberUser = (userId: string) => {
  try {
    localStorage.setItem(REMEMBERED_USER, userId);
  } catch {
    return;
  }
};

export const forgetUser = () => {
  try {
    localStorage.removeItem(REMEMBERED_USER);
  } catch {
    return;
  }
};
