export type App = {
  id: string;
  name: string;
  url: string;
  redirectUris: string[];
  ownerId: string;
  ownerType: "user" | "org";
};

export type Me = {
  id: string;
  name: string;
  email?: string;
  orgs: { id: string; name: string }[];
};
