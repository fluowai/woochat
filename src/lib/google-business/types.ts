export interface PlaceCategory {
  id: string;
  account_id: string;
  name: string;
  rank: number;
  created_at: string;
  updated_at: string;
}

export interface PlaceLocation {
  id: string;
  account_id: string;
  category_id: string | null;
  name: string;
  address?: string | null;
  phone?: string | null;
  latitude: number;
  longitude: number;
  google_place_id?: string | null;
  google_maps_url?: string | null;
  created_at: string;
  updated_at: string;
  category?: PlaceCategory | null;
}

export interface GoogleBusinessConfig {
  id: string;
  account_id: string;
  business_name?: string | null;
  main_place_id?: string | null;
  review_link?: string | null;
  auto_review_request: boolean;
  min_satisfaction_score: number;
  created_at: string;
  updated_at: string;
}
