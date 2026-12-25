export interface Tag {
  id: number;
  name: string;
  slug: string;
}

export interface TagPayload {
  name: string;
  slug?: string;
}