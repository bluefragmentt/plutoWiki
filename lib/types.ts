export type ThemeSettings = {
  sidebarBg: string;
  sidebarText: string;
  topbarBg: string;
  topbarText: string;
  contentBg: string;
  contentText: string;
  editorBg: string;
  accent: string;
  loginBg: string;
  loginOverlay: number;
};

export type SiteSettings = {
  name: string;
  description: string;
  logo: string;
  header: string;
  logoText: string;
  favicon: string;
  homePage: string;
  footer: string;
};

export type AccessSettings = {
  publicAccess: boolean;
  allowSignup: boolean;
};

export type OidcSettings = {
  enabled: boolean;
  name: string;
  issuer: string;
  clientId: string;
  clientSecret: string;
  scopes: string;
};

export type Settings = {
  site: SiteSettings;
  theme: ThemeSettings;
  access: AccessSettings;
  oidc: OidcSettings;
};

export type PublicSettings = {
  site: SiteSettings;
  theme: ThemeSettings;
  access: AccessSettings;
  oidc: { enabled: boolean; name: string };
};

export type PageMeta = {
  slug: string;
  title: string;
  pinned: boolean;
  tags: string[];
  created: string;
  updated: string;
  size: number;
};

export type Page = PageMeta & {
  content: string;
  frontmatter: Record<string, unknown>;
};

export type PageTreeNode =
  | {
      type: "folder";
      name: string;
      path: string;
      children: PageTreeNode[];
    }
  | {
      type: "page";
      name: string;
      slug: string;
      title: string;
      pinned: boolean;
      updated: string;
    };

export type UserRole = "admin" | "user";

export type StoredUser = {
  id: string;
  username: string | null;
  name: string;
  email: string | null;
  passwordHash: string | null;
  role: UserRole;
  provider: "credentials" | "oidc";
  createdAt: string;
  lastLoginAt: string | null;
};

export type SafeUser = Omit<StoredUser, "passwordHash">;

export type SessionUser = {
  id: string;
  name: string;
  email: string | null;
  username: string | null;
  role: UserRole;
};

export const DEFAULT_SETTINGS: Settings = {
  site: {
    name: "PlutoWiki",
    description: "",
    logo: "",
    header: "",
    logoText: "",
    favicon: "",
    homePage: "home",
    footer: "",
  },
  theme: {
    sidebarBg: "#000000",
    sidebarText: "#a9a9b4",
    topbarBg: "#000000",
    topbarText: "#f2f2f5",
    contentBg: "#1c1c1f",
    contentText: "#e6e6ea",
    editorBg: "#242428",
    accent: "#4c8dff",
    loginBg: "",
    loginOverlay: 65,
  },
  access: {
    publicAccess: false,
    allowSignup: false,
  },
  oidc: {
    enabled: false,
    name: "Single sign-on",
    issuer: "",
    clientId: "",
    clientSecret: "",
    scopes: "openid profile email",
  },
};
