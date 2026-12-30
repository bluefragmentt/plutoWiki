export type ThemeSettings = {
  sidebarBg: string;
  sidebarText: string;
  topbarBg: string;
  topbarText: string;
  contentBg: string;
  contentText: string;
  editorBg: string;
  accent: string;
  link: string;
  loginBg: string;
  loginOverlay: number;
};

export type SiteSettings = {
  name: string;
  description: string;
  /** Wide image at the top of the sidebar. */
  header: string;
  /** Square mark in the sidebar, also used as the browser favicon. */
  icon: string;
  /** Image for every other surface, such as the login page. */
  logo: string;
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
  /** Starting point copied when a new page picks this page as a template. */
  template: boolean;
  /** Display name of the page's creator, kept for readability in frontmatter. */
  author: string | null;
  /** UUID of the creator: the identity that survives a username change. */
  authorId: string | null;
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
      type: "branch";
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
  /** `/media/avatars/...` URL, or "" for the initial fallback. */
  avatar: string;
  email: string | null;
  passwordHash: string | null;
  role: UserRole;
  provider: "credentials" | "oidc";
  createdAt: string;
  lastLoginAt: string | null;
};

export type SafeUser = Omit<StoredUser, "passwordHash">;

/** An admin API token, as shown in Settings. The secret is never stored. */
export type ApiToken = {
  id: string;
  name: string;
  /** UUID of the admin who created it, resolved for page authorship. */
  createdById?: string | null;
  /** A recognisable fragment, e.g. `pluto_AbCdEf…9xYz`. */
  prefix: string;
  createdAt: string;
  createdBy: string | null;
  lastUsedAt: string | null;
};

export type SessionUser = {
  id: string;
  name: string;
  avatar: string;
  email: string | null;
  username: string | null;
  role: UserRole;
};

export const DEFAULT_SETTINGS: Settings = {
  site: {
    name: "PlutoWiki",
    description: "",
    header: "",
    icon: "",
    logo: "",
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
    link: "#7ea8ff",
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
