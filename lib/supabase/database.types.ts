
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "court_open_hours": {
                  Row: {
                    "court_id": string,"created_at": string,"end_time": string,"hour_range": unknown,"id": string,"start_time": string,"updated_at": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "court_id": string,"created_at"?: string,"end_time": string,"hour_range"?: never,"id"?: string,"start_time": string,"updated_at"?: string,"weekday": number
                  }
                  Update: {
                    "court_id"?: string,"created_at"?: string,"end_time"?: string,"hour_range"?: never,"id"?: string,"start_time"?: string,"updated_at"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "court_open_hours_court_id_fkey"
      columns: ["court_id"]
isOneToOne: false
      referencedRelation: "courts"
      referencedColumns: ["id"]
    }
                  ]
                },"court_rate_rules": {
                  Row: {
                    "court_id": string,"created_at": string,"end_time": string,"hour_range": unknown,"hourly_rate": number,"id": string,"label": string | null,"start_time": string,"updated_at": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "court_id": string,"created_at"?: string,"end_time": string,"hour_range"?: never,"hourly_rate": number,"id"?: string,"label"?: string | null,"start_time": string,"updated_at"?: string,"weekday": number
                  }
                  Update: {
                    "court_id"?: string,"created_at"?: string,"end_time"?: string,"hour_range"?: never,"hourly_rate"?: number,"id"?: string,"label"?: string | null,"start_time"?: string,"updated_at"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "court_rate_rules_court_id_fkey"
      columns: ["court_id"]
isOneToOne: false
      referencedRelation: "courts"
      referencedColumns: ["id"]
    }
                  ]
                },"courts": {
                  Row: {
                    "bookable_until": string | null,"created_at": string,"has_lights": boolean,"id": string,"is_active": boolean,"is_indoor": boolean,"name": string,"surface": string | null,"updated_at": string,"venue_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bookable_until"?: string | null,"created_at"?: string,"has_lights"?: boolean,"id"?: string,"is_active"?: boolean,"is_indoor"?: boolean,"name": string,"surface"?: string | null,"updated_at"?: string,"venue_id": string
                  }
                  Update: {
                    "bookable_until"?: string | null,"created_at"?: string,"has_lights"?: boolean,"id"?: string,"is_active"?: boolean,"is_indoor"?: boolean,"name"?: string,"surface"?: string | null,"updated_at"?: string,"venue_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "courts_venue_id_fkey"
      columns: ["venue_id"]
isOneToOne: false
      referencedRelation: "venue_summaries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "courts_venue_id_fkey"
      columns: ["venue_id"]
isOneToOne: false
      referencedRelation: "venues"
      referencedColumns: ["id"]
    }
                  ]
                },"owner_applications": {
                  Row: {
                    "admin_note": string | null,"business_name": string,"contact_number": string,"created_at": string,"document_path": string | null,"id": string,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["application_status"],"updated_at": string,"user_id": string,"venue_address": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_note"?: string | null,"business_name": string,"contact_number": string,"created_at"?: string,"document_path"?: string | null,"id"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["application_status"],"updated_at"?: string,"user_id": string,"venue_address": string
                  }
                  Update: {
                    "admin_note"?: string | null,"business_name"?: string,"contact_number"?: string,"created_at"?: string,"document_path"?: string | null,"id"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["application_status"],"updated_at"?: string,"user_id"?: string,"venue_address"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "owner_applications_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "owner_applications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"full_name": string | null,"id": string,"is_suspended": boolean,"mobile_number": string | null,"profile_completed": boolean,"role": Database["public"]['Enums']["user_role"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string,"full_name"?: string | null,"id": string,"is_suspended"?: boolean,"mobile_number"?: string | null,"profile_completed"?: boolean,"role"?: Database["public"]['Enums']["user_role"],"updated_at"?: string
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string,"full_name"?: string | null,"id"?: string,"is_suspended"?: boolean,"mobile_number"?: string | null,"profile_completed"?: boolean,"role"?: Database["public"]['Enums']["user_role"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"venue_photos": {
                  Row: {
                    "created_at": string,"id": string,"path": string,"sort_order": number,"updated_at": string,"venue_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"path": string,"sort_order"?: number,"updated_at"?: string,"venue_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"path"?: string,"sort_order"?: number,"updated_at"?: string,"venue_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "venue_photos_venue_id_fkey"
      columns: ["venue_id"]
isOneToOne: false
      referencedRelation: "venue_summaries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "venue_photos_venue_id_fkey"
      columns: ["venue_id"]
isOneToOne: false
      referencedRelation: "venues"
      referencedColumns: ["id"]
    }
                  ]
                },"venues": {
                  Row: {
                    "address": string,"amenities": (string)[],"barangay": string,"cancellation_cutoff_hours": number,"cancellation_policy_note": string | null,"contact_number": string | null,"created_at": string,"description": string | null,"gcash_name": string | null,"gcash_number": string | null,"id": string,"is_published": boolean,"is_suspended": boolean,"lat": number | null,"lng": number | null,"name": string,"owner_id": string,"qr_image_path": string | null,"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"amenities"?: (string)[],"barangay": string,"cancellation_cutoff_hours"?: number,"cancellation_policy_note"?: string | null,"contact_number"?: string | null,"created_at"?: string,"description"?: string | null,"gcash_name"?: string | null,"gcash_number"?: string | null,"id"?: string,"is_published"?: boolean,"is_suspended"?: boolean,"lat"?: number | null,"lng"?: number | null,"name": string,"owner_id": string,"qr_image_path"?: string | null,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string,"amenities"?: (string)[],"barangay"?: string,"cancellation_cutoff_hours"?: number,"cancellation_policy_note"?: string | null,"contact_number"?: string | null,"created_at"?: string,"description"?: string | null,"gcash_name"?: string | null,"gcash_number"?: string | null,"id"?: string,"is_published"?: boolean,"is_suspended"?: boolean,"lat"?: number | null,"lng"?: number | null,"name"?: string,"owner_id"?: string,"qr_image_path"?: string | null,"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "venues_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "venue_summaries": {
                  Row: {
                    "address": string,"amenities": (string)[],"barangay": string,"court_count": number | null,"cover_path": string | null,"created_at": string,"has_24_7": boolean | null,"has_indoor": boolean | null,"has_lights": boolean | null,"has_outdoor": boolean | null,"id": string,"lat": number | null,"lng": number | null,"min_rate": number | null,"name": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                           "address"?: string | null,"amenities"?: (string)[] | null,"barangay"?: string | null,"court_count"?: never,"cover_path"?: never,"created_at"?: string | null,"has_24_7"?: never,"has_indoor"?: never,"has_lights"?: never,"has_outdoor"?: never,"id"?: string | null,"lat"?: number | null,"lng"?: number | null,"min_rate"?: never,"name"?: string | null,"slug"?: string | null
                         }
                        Update: {
                           "address"?: string | null,"amenities"?: (string)[] | null,"barangay"?: string | null,"court_count"?: never,"cover_path"?: never,"created_at"?: string | null,"has_24_7"?: never,"has_indoor"?: never,"has_lights"?: never,"has_outdoor"?: never,"id"?: string | null,"lat"?: number | null,"lng"?: number | null,"min_rate"?: never,"name"?: string | null,"slug"?: string | null
                         }
                        Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "admin_set_suspended":
{ Args: { "p_suspended": boolean,"p_user_id": string }; Returns: undefined
                           },
"admin_set_user_role":
{ Args: { "p_role": Database["public"]['Enums']["user_role"],"p_user_id": string }; Returns: undefined
                           },
"admin_set_venue_suspended":
{ Args: { "p_suspended": boolean,"p_venue_id": string }; Returns: undefined
                           },
"approve_owner_application":
{ Args: { "p_id": string,"p_note"?: string }; Returns: undefined
                           },
"copy_court_schedule":
{ Args: { "p_from_court_id": string,"p_to_court_id": string }; Returns: undefined
                           },
"court_activation_problem":
{ Args: { "p_court_id": string }; Returns: string
                           },
"court_is_public":
{ Args: { "p_court_id": string }; Returns: boolean
                           },
"court_pricing_gaps":
{ Args: { "p_court_id": string }; Returns: {
              "hour": number,"weekday": number
            }[]
                           },
"current_user_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["user_role"]
                           },
"hour_to_time":
{ Args: { "p_hour": number }; Returns: string
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_owner":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"owns_court":
{ Args: { "p_court_id": string }; Returns: boolean
                           },
"owns_venue":
{ Args: { "p_venue_id": string }; Returns: boolean
                           },
"owns_venue_path":
{ Args: { "p_name": string }; Returns: boolean
                           },
"reject_owner_application":
{ Args: { "p_id": string,"p_note": string }; Returns: undefined
                           },
"set_court_schedule":
{ Args: { "p_court_id": string,"p_hours": Json,"p_rates": Json }; Returns: undefined
                           },
"submit_owner_application":
{ Args: { "p_business_name": string,"p_contact_number": string,"p_document_path"?: string,"p_venue_address": string }; Returns: string
                           },
"venue_is_public":
{ Args: { "p_venue_id": string }; Returns: boolean
                           }
          }
          Enums: {
            "application_status": "pending"|"approved"|"rejected","user_role": "player"|"owner"|"admin"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "application_status": ["pending", "approved", "rejected"],"user_role": ["player", "owner", "admin"]
          }
        }
} as const
