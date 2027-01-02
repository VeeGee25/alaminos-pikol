
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "bookings": {
                  Row: {
                    "booked_by": string,"cancel_note": string | null,"cancel_reason": Database["public"]['Enums']["cancel_reason"] | null,"cancelled_at": string | null,"closure_id": string | null,"court_id": string,"created_at": string,"decided_at": string | null,"decided_by": string | null,"display_name": string | null,"during": unknown,"ends_at": string,"hours": number,"id": string,"is_no_show": boolean,"is_open_play": boolean,"no_show_marked_at": string | null,"original_ends_at": string | null,"original_total": number | null,"paid_confirmed_at": string | null,"payment_method": Database["public"]['Enums']["payment_method"],"payment_note": string | null,"payment_player_note": string | null,"payment_proof_path": string | null,"payment_reference": string | null,"payment_status": Database["public"]['Enums']["payment_status"],"payment_submitted_at": string | null,"price_breakdown": NonNullable<Json>,"rejection_reason": string | null,"respond_by": string | null,"starts_at": string,"status": Database["public"]['Enums']["booking_status"],"total_amount": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "booked_by": string,"cancel_note"?: string | null,"cancel_reason"?: Database["public"]['Enums']["cancel_reason"] | null,"cancelled_at"?: string | null,"closure_id"?: string | null,"court_id": string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"display_name"?: string | null,"during"?: never,"ends_at": string,"hours": number,"id"?: string,"is_no_show"?: boolean,"is_open_play"?: boolean,"no_show_marked_at"?: string | null,"original_ends_at"?: string | null,"original_total"?: number | null,"paid_confirmed_at"?: string | null,"payment_method": Database["public"]['Enums']["payment_method"],"payment_note"?: string | null,"payment_player_note"?: string | null,"payment_proof_path"?: string | null,"payment_reference"?: string | null,"payment_status"?: Database["public"]['Enums']["payment_status"],"payment_submitted_at"?: string | null,"price_breakdown": NonNullable<Json>,"rejection_reason"?: string | null,"respond_by"?: string | null,"starts_at": string,"status"?: Database["public"]['Enums']["booking_status"],"total_amount": number,"updated_at"?: string
                  }
                  Update: {
                    "booked_by"?: string,"cancel_note"?: string | null,"cancel_reason"?: Database["public"]['Enums']["cancel_reason"] | null,"cancelled_at"?: string | null,"closure_id"?: string | null,"court_id"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"display_name"?: string | null,"during"?: never,"ends_at"?: string,"hours"?: number,"id"?: string,"is_no_show"?: boolean,"is_open_play"?: boolean,"no_show_marked_at"?: string | null,"original_ends_at"?: string | null,"original_total"?: number | null,"paid_confirmed_at"?: string | null,"payment_method"?: Database["public"]['Enums']["payment_method"],"payment_note"?: string | null,"payment_player_note"?: string | null,"payment_proof_path"?: string | null,"payment_reference"?: string | null,"payment_status"?: Database["public"]['Enums']["payment_status"],"payment_submitted_at"?: string | null,"price_breakdown"?: NonNullable<Json>,"rejection_reason"?: string | null,"respond_by"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["booking_status"],"total_amount"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bookings_booked_by_fkey"
      columns: ["booked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_closure_id_fkey"
      columns: ["closure_id"]
isOneToOne: false
      referencedRelation: "court_closures"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_court_id_fkey"
      columns: ["court_id"]
isOneToOne: false
      referencedRelation: "courts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"court_closures": {
                  Row: {
                    "court_id": string,"created_at": string,"created_by": string | null,"during": unknown,"ends_at": string,"id": string,"note": string | null,"reason": Database["public"]['Enums']["cancel_reason"],"starts_at": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "court_id": string,"created_at"?: string,"created_by"?: string | null,"during"?: never,"ends_at": string,"id"?: string,"note"?: string | null,"reason": Database["public"]['Enums']["cancel_reason"],"starts_at": string,"updated_at"?: string
                  }
                  Update: {
                    "court_id"?: string,"created_at"?: string,"created_by"?: string | null,"during"?: never,"ends_at"?: string,"id"?: string,"note"?: string | null,"reason"?: Database["public"]['Enums']["cancel_reason"],"starts_at"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "court_closures_court_id_fkey"
      columns: ["court_id"]
isOneToOne: false
      referencedRelation: "courts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "court_closures_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"court_open_hours": {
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
                },"external_reservations": {
                  Row: {
                    "court_id": string,"created_at": string,"during": unknown,"ends_at": string,"id": string,"name": string,"notes": string | null,"source": string,"starts_at": string,"total_amount": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "court_id": string,"created_at"?: string,"during"?: never,"ends_at": string,"id"?: string,"name": string,"notes"?: string | null,"source"?: string,"starts_at": string,"total_amount"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "court_id"?: string,"created_at"?: string,"during"?: never,"ends_at"?: string,"id"?: string,"name"?: string,"notes"?: string | null,"source"?: string,"starts_at"?: string,"total_amount"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "external_reservations_court_id_fkey"
      columns: ["court_id"]
isOneToOne: false
      referencedRelation: "courts"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_preferences": {
                  Row: {
                    "created_at": string,"email_enabled": boolean,"id": string,"push_enabled": boolean,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email_enabled"?: boolean,"id"?: string,"push_enabled"?: boolean,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"email_enabled"?: boolean,"id"?: string,"push_enabled"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_preferences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string,"booking_id": string | null,"created_at": string,"email_sent_at": string | null,"id": string,"link": string | null,"push_sent_at": string | null,"read_at": string | null,"title": string,"type": Database["public"]['Enums']["notification_type"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"booking_id"?: string | null,"created_at"?: string,"email_sent_at"?: string | null,"id"?: string,"link"?: string | null,"push_sent_at"?: string | null,"read_at"?: string | null,"title": string,"type": Database["public"]['Enums']["notification_type"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"booking_id"?: string | null,"created_at"?: string,"email_sent_at"?: string | null,"id"?: string,"link"?: string | null,"push_sent_at"?: string | null,"read_at"?: string | null,"title"?: string,"type"?: Database["public"]['Enums']["notification_type"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"open_play_participants": {
                  Row: {
                    "created_at": string,"id": string,"joined_at": string,"left_at": string | null,"removed_at": string | null,"session_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"joined_at"?: string,"left_at"?: string | null,"removed_at"?: string | null,"session_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"joined_at"?: string,"left_at"?: string | null,"removed_at"?: string | null,"session_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "open_play_participants_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "open_play_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "open_play_participants_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"open_play_sessions": {
                  Row: {
                    "booking_id": string,"cancelled_at": string | null,"closed_at": string | null,"created_at": string,"description": string | null,"host_id": string,"id": string,"max_players": number,"price_per_person": number,"skill_level": Database["public"]['Enums']["skill_level"],"status": Database["public"]['Enums']["open_play_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "booking_id": string,"cancelled_at"?: string | null,"closed_at"?: string | null,"created_at"?: string,"description"?: string | null,"host_id": string,"id"?: string,"max_players": number,"price_per_person": number,"skill_level"?: Database["public"]['Enums']["skill_level"],"status"?: Database["public"]['Enums']["open_play_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "booking_id"?: string,"cancelled_at"?: string | null,"closed_at"?: string | null,"created_at"?: string,"description"?: string | null,"host_id"?: string,"id"?: string,"max_players"?: number,"price_per_person"?: number,"skill_level"?: Database["public"]['Enums']["skill_level"],"status"?: Database["public"]['Enums']["open_play_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "open_play_sessions_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: true
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "open_play_sessions_host_id_fkey"
      columns: ["host_id"]
isOneToOne: false
      referencedRelation: "profiles"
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
                },"owner_claims": {
                  Row: {
                    "created_at": string,"expires_at": string,"token_hash": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_at": string,"token_hash": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"expires_at"?: string,"token_hash"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "owner_claims_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"problem_reports": {
                  Row: {
                    "app_version": string | null,"created_at": string,"description": string,"diagnostics": Json | null,"id": string,"page_path": string,"resolved_at": string | null,"screenshot_path": string | null,"sender_hash": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "app_version"?: string | null,"created_at"?: string,"description": string,"diagnostics"?: Json | null,"id"?: string,"page_path": string,"resolved_at"?: string | null,"screenshot_path"?: string | null,"sender_hash": string,"user_id"?: string | null
                  }
                  Update: {
                    "app_version"?: string | null,"created_at"?: string,"description"?: string,"diagnostics"?: Json | null,"id"?: string,"page_path"?: string,"resolved_at"?: string | null,"screenshot_path"?: string | null,"sender_hash"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "problem_reports_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"deleted_at": string | null,"full_name": string | null,"id": string,"is_suspended": boolean,"mobile_number": string | null,"profile_completed": boolean,"role": Database["public"]['Enums']["user_role"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"full_name"?: string | null,"id": string,"is_suspended"?: boolean,"mobile_number"?: string | null,"profile_completed"?: boolean,"role"?: Database["public"]['Enums']["user_role"],"updated_at"?: string
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"full_name"?: string | null,"id"?: string,"is_suspended"?: boolean,"mobile_number"?: string | null,"profile_completed"?: boolean,"role"?: Database["public"]['Enums']["user_role"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"id": string,"p256dh": string,"updated_at": string,"user_agent": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"id"?: string,"p256dh": string,"updated_at"?: string,"user_agent"?: string | null,"user_id": string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"id"?: string,"p256dh"?: string,"updated_at"?: string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"reviews": {
                  Row: {
                    "author_id": string,"booking_id": string | null,"comment": string | null,"created_at": string,"hidden_at": string | null,"hidden_by": string | null,"id": string,"is_hidden": boolean,"owner_replied_at": string | null,"owner_reply": string | null,"rating": number,"updated_at": string,"venue_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"booking_id"?: string | null,"comment"?: string | null,"created_at"?: string,"hidden_at"?: string | null,"hidden_by"?: string | null,"id"?: string,"is_hidden"?: boolean,"owner_replied_at"?: string | null,"owner_reply"?: string | null,"rating": number,"updated_at"?: string,"venue_id": string
                  }
                  Update: {
                    "author_id"?: string,"booking_id"?: string | null,"comment"?: string | null,"created_at"?: string,"hidden_at"?: string | null,"hidden_by"?: string | null,"id"?: string,"is_hidden"?: boolean,"owner_replied_at"?: string | null,"owner_reply"?: string | null,"rating"?: number,"updated_at"?: string,"venue_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: true
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_hidden_by_fkey"
      columns: ["hidden_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_venue_id_fkey"
      columns: ["venue_id"]
isOneToOne: false
      referencedRelation: "venue_summaries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_venue_id_fkey"
      columns: ["venue_id"]
isOneToOne: false
      referencedRelation: "venues"
      referencedColumns: ["id"]
    }
                  ]
                },"sheet_links": {
                  Row: {
                    "created_at": string,"dirty_at": string | null,"id": string,"last_error": string | null,"last_synced_at": string | null,"locked_until": string | null,"spreadsheet_id": string,"status": Database["public"]['Enums']["sheet_link_status"],"updated_at": string,"venue_id": string,"verification_code": string,"watch_channel_id": string | null,"watch_expires_at": string | null,"watch_resource_id": string | null,"watch_token": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"dirty_at"?: string | null,"id"?: string,"last_error"?: string | null,"last_synced_at"?: string | null,"locked_until"?: string | null,"spreadsheet_id": string,"status"?: Database["public"]['Enums']["sheet_link_status"],"updated_at"?: string,"venue_id": string,"verification_code": string,"watch_channel_id"?: string | null,"watch_expires_at"?: string | null,"watch_resource_id"?: string | null,"watch_token"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"dirty_at"?: string | null,"id"?: string,"last_error"?: string | null,"last_synced_at"?: string | null,"locked_until"?: string | null,"spreadsheet_id"?: string,"status"?: Database["public"]['Enums']["sheet_link_status"],"updated_at"?: string,"venue_id"?: string,"verification_code"?: string,"watch_channel_id"?: string | null,"watch_expires_at"?: string | null,"watch_resource_id"?: string | null,"watch_token"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sheet_links_venue_id_fkey"
      columns: ["venue_id"]
isOneToOne: true
      referencedRelation: "venue_summaries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sheet_links_venue_id_fkey"
      columns: ["venue_id"]
isOneToOne: true
      referencedRelation: "venues"
      referencedColumns: ["id"]
    }
                  ]
                },"sheet_rows": {
                  Row: {
                    "booking_id": string | null,"created_at": string,"external_id": string | null,"link_id": string,"row_id": string,"synced": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "booking_id"?: string | null,"created_at"?: string,"external_id"?: string | null,"link_id": string,"row_id": string,"synced"?: NonNullable<Json>
                  }
                  Update: {
                    "booking_id"?: string | null,"created_at"?: string,"external_id"?: string | null,"link_id"?: string,"row_id"?: string,"synced"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "sheet_rows_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: true
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sheet_rows_external_id_fkey"
      columns: ["external_id"]
isOneToOne: true
      referencedRelation: "external_reservations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sheet_rows_link_id_fkey"
      columns: ["link_id"]
isOneToOne: false
      referencedRelation: "sheet_links"
      referencedColumns: ["id"]
    }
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
                    "address": string,"amenities": (string)[],"barangay": string,"cancellation_cutoff_hours": number,"cancellation_policy_note": string | null,"contact_number": string | null,"created_at": string,"deleted_at": string | null,"description": string | null,"gcash_name": string | null,"gcash_number": string | null,"id": string,"is_published": boolean,"is_suspended": boolean,"lat": number | null,"lng": number | null,"name": string,"owner_id": string,"qr_image_path": string | null,"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"amenities"?: (string)[],"barangay": string,"cancellation_cutoff_hours"?: number,"cancellation_policy_note"?: string | null,"contact_number"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"description"?: string | null,"gcash_name"?: string | null,"gcash_number"?: string | null,"id"?: string,"is_published"?: boolean,"is_suspended"?: boolean,"lat"?: number | null,"lng"?: number | null,"name": string,"owner_id": string,"qr_image_path"?: string | null,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string,"amenities"?: (string)[],"barangay"?: string,"cancellation_cutoff_hours"?: number,"cancellation_policy_note"?: string | null,"contact_number"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"description"?: string | null,"gcash_name"?: string | null,"gcash_number"?: string | null,"id"?: string,"is_published"?: boolean,"is_suspended"?: boolean,"lat"?: number | null,"lng"?: number | null,"name"?: string,"owner_id"?: string,"qr_image_path"?: string | null,"slug"?: string,"updated_at"?: string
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
                    "address": string,"amenities": (string)[],"avg_rating": number | null,"barangay": string,"court_count": number | null,"cover_path": string | null,"created_at": string,"has_24_7": boolean | null,"has_indoor": boolean | null,"has_lights": boolean | null,"has_outdoor": boolean | null,"id": string,"lat": number | null,"lng": number | null,"min_rate": number | null,"name": string,"review_count": number | null,"slug": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "admin_booking_stats":
{ Args: { "p_weeks"?: number }; Returns: {
              "bookings": number,"cancelled": number,"hours": number,"no_shows": number,"paid_amount": number,"venue_id": string,"venue_name": string,"week_start": string
            }[]
                           },
"admin_create_venue":
{ Args: { "p_address": string,"p_barangay": string,"p_contact_number"?: string,"p_description"?: string,"p_lat": number,"p_lng": number,"p_name": string,"p_owner_id": string,"p_slug": string }; Returns: string
                           },
"admin_delete_review":
{ Args: { "p_review_id": string }; Returns: undefined
                           },
"admin_delete_user":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"admin_delete_venue":
{ Args: { "p_note"?: string,"p_venue_id": string }; Returns: string
                           },
"admin_list_users":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_role"?: Database["public"]['Enums']["user_role"],"p_search"?: string,"p_suspended"?: boolean }; Returns: {
              "booking_count": number,"created_at": string,"email": string,"full_name": string,"id": string,"is_suspended": boolean,"last_sign_in_at": string,"mobile_number": string,"no_show_count": number,"role": Database["public"]['Enums']["user_role"],"total_count": number,"venue_count": number
            }[]
                           },
"admin_set_review_hidden":
{ Args: { "p_hidden": boolean,"p_review_id": string }; Returns: undefined
                           },
"admin_set_suspended":
{ Args: { "p_suspended": boolean,"p_user_id": string }; Returns: undefined
                           },
"admin_set_user_role":
{ Args: { "p_role": Database["public"]['Enums']["user_role"],"p_user_id": string }; Returns: undefined
                           },
"admin_set_venue_suspended":
{ Args: { "p_note"?: string,"p_suspended": boolean,"p_venue_id": string }; Returns: undefined
                           },
"apply_sheet_changes":
{ Args: { "p_link_id": string,"p_ops": Json }; Returns: Json
                           },
"approve_owner_application":
{ Args: { "p_id": string,"p_note"?: string }; Returns: undefined
                           },
"auto_accept_expired_bookings":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"booking_check":
{ Args: { "p_court_id": string,"p_hours": number,"p_starts_at": string }; Returns: Json
                           },
"booking_initial_status":
{ Args: { "p_now": string,"p_starts_at": string }; Returns: Database["public"]['Enums']["booking_status"]
                           },
"booking_time_label":
{ Args: { "p_ends_at": string,"p_starts_at": string }; Returns: string
                           },
"cancel_reason_label":
{ Args: { "p_reason": Database["public"]['Enums']["cancel_reason"] }; Returns: string
                           },
"claim_sheet_sync":
{ Args: { "p_link_id": string }; Returns: string
                           },
"closure_conflicts":
{ Args: { "p_court_ids": (string)[],"p_ends_at": string,"p_starts_at": string,"p_venue_id": string }; Returns: number
                           },
"closure_targets":
{ Args: { "p_court_ids": (string)[],"p_ends_at": string,"p_starts_at": string,"p_venue_id": string }; Returns: (string)[]
                           },
"complete_open_play_sessions":
{ Args: Record<PropertyKey, never>; Returns: number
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
"court_slot_rates":
{ Args: { "p_court_id": string,"p_hours": number,"p_starts_at": string }; Returns: {
              "hour": number,"is_open": boolean,"local_date": string,"rate": number,"slot_start": string,"weekday": number
            }[]
                           },
"create_booking":
{ Args: { "p_court_id": string,"p_display_name"?: string,"p_hours": number,"p_payment_method": Database["public"]['Enums']["payment_method"],"p_starts_at": string }; Returns: string
                           },
"create_closure":
{ Args: { "p_court_ids": (string)[],"p_ends_at": string,"p_note"?: string,"p_reason": Database["public"]['Enums']["cancel_reason"],"p_starts_at": string,"p_venue_id": string }; Returns: Json
                           },
"create_open_play":
{ Args: { "p_booking_id": string,"p_description"?: string,"p_max_players": number,"p_price_per_person": number,"p_skill_level"?: Database["public"]['Enums']["skill_level"],"p_title": string }; Returns: string
                           },
"current_user_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["user_role"]
                           },
"delete_closure":
{ Args: { "p_closure_id": string }; Returns: undefined
                           },
"disconnect_sheet":
{ Args: { "p_remove_reservations": boolean,"p_venue_id": string }; Returns: undefined
                           },
"effective_booking_status":
{ Args: { "p_respond_by": string,"p_status": Database["public"]['Enums']["booking_status"] }; Returns: Database["public"]['Enums']["booking_status"]
                           },
"end_booking_early":
{ Args: { "p_booking_id": string,"p_closure_id"?: string,"p_cut": string,"p_note": string,"p_reason": Database["public"]['Enums']["cancel_reason"] }; Returns: undefined
                           },
"external_reservation_price":
{ Args: { "p_court_id": string,"p_ends_at": string,"p_starts_at": string }; Returns: number
                           },
"finish_sheet_sync":
{ Args: { "p_error": string,"p_link_id": string,"p_started": string }; Returns: boolean
                           },
"first_name":
{ Args: { "p_full_name": string }; Returns: string
                           },
"get_courts_days":
{ Args: { "p_court_ids": string[],"p_from": string,"p_to": string }; Returns: {
              "cells": Json,"court_id": string
            }[]
                           },
"get_court_week":
{ Args: { "p_court_id": string,"p_week_start": string }; Returns: {
              "closed_reason": string,"day": string,"hour": number,"is_mine": boolean,"open_play_id": string,"rate": number,"slot_start": string,"spots_left": number,"state": string
            }[]
                           },
"get_court_week_names":
{ Args: { "p_court_id": string,"p_week_start": string }; Returns: {
              "name": string,"slot_start": string
            }[]
                           },
"get_open_play":
{ Args: { "p_session_id": string }; Returns: {
              "address": string,"barangay": string,"booking_id": string,"court_id": string,"court_name": string,"description": string,"ends_at": string,"has_lights": boolean,"host_first_name": string,"host_mobile": string,"hosted_by_venue": boolean,"id": string,"is_host": boolean,"is_indoor": boolean,"is_joined": boolean,"is_venue_owner": boolean,"max_players": number,"price_per_person": number,"skill_level": Database["public"]['Enums']["skill_level"],"spots_left": number,"starts_at": string,"state": string,"taken": number,"title": string,"venue_contact": string,"venue_id": string,"venue_name": string,"venue_slug": string
            }[]
                           },
"get_venue_reviews":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_venue_id": string }; Returns: {
              "author_first_name": string,"comment": string,"court_name": string,"created_at": string,"id": string,"owner_replied_at": string,"owner_reply": string,"rating": number
            }[]
                           },
"has_booking_at_venue":
{ Args: { "p_venue_id": string }; Returns: boolean
                           },
"has_booking_on_court":
{ Args: { "p_court_id": string }; Returns: boolean
                           },
"hour_to_time":
{ Args: { "p_hour": number }; Returns: string
                           },
"import_sheet_rows":
{ Args: { "p_link_id": string,"p_rows": Json }; Returns: Json
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_open_play_participant":
{ Args: { "p_session_id": string }; Returns: boolean
                           },
"is_owner":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_player_of_mine":
{ Args: { "p_user_id": string }; Returns: boolean
                           },
"join_open_play":
{ Args: { "p_session_id": string }; Returns: Database["public"]['Enums']["open_play_status"]
                           },
"leave_open_play":
{ Args: { "p_session_id": string }; Returns: undefined
                           },
"list_open_play":
{ Args: { "p_date"?: string,"p_limit"?: number,"p_skill_level"?: Database["public"]['Enums']["skill_level"],"p_venue_id"?: string }; Returns: {
              "barangay": string,"court_id": string,"court_name": string,"description": string,"ends_at": string,"host_first_name": string,"hosted_by_venue": boolean,"id": string,"is_host": boolean,"is_indoor": boolean,"is_joined": boolean,"max_players": number,"price_per_person": number,"skill_level": Database["public"]['Enums']["skill_level"],"spots_left": number,"starts_at": string,"status": string,"taken": number,"title": string,"venue_id": string,"venue_name": string,"venue_slug": string
            }[]
                           },
"manages_open_play":
{ Args: { "p_session_id": string }; Returns: boolean
                           },
"month_list_label":
{ Args: { "p_months": (string)[] }; Returns: string
                           },
"notify":
{ Args: { "p_body": string,"p_booking_id"?: string,"p_link"?: string,"p_title": string,"p_type": Database["public"]['Enums']["notification_type"],"p_user_id": string }; Returns: undefined
                           },
"open_play_check_details":
{ Args: { "p_max_players": number,"p_price_per_person": number,"p_title": string }; Returns: undefined
                           },
"open_play_insert":
{ Args: { "p_booking_id": string,"p_description": string,"p_host_id": string,"p_max_players": number,"p_price_per_person": number,"p_skill_level": Database["public"]['Enums']["skill_level"],"p_title": string }; Returns: string
                           },
"open_play_lock":
{ Args: { "p_session_id": string }; Returns: {
              "booking_status": Database["public"]['Enums']["booking_status"],"court_name": string,"ends_at": string,"host_id": string,"id": string,"max_players": number,"respond_by": string,"starts_at": string,"status": Database["public"]['Enums']["open_play_status"],"title": string,"venue_name": string,"venue_public": boolean
            }[]
                           },
"open_play_lock_for_host":
{ Args: { "p_session_id": string }; Returns: {
              "ends_at": string,"host_id": string,"id": string,"max_players": number,"price_per_person": number,"starts_at": string,"title": string
            }[]
                           },
"open_play_roster":
{ Args: { "p_session_id": string }; Returns: {
              "full_name": string,"is_host": boolean,"joined_at": string,"mobile_number": string,"user_id": string
            }[]
                           },
"open_play_taken":
{ Args: { "p_session_id": string }; Returns: number
                           },
"owner_add_walk_in":
{ Args: { "p_court_id": string,"p_hours": number,"p_name"?: string,"p_starts_at": string }; Returns: string
                           },
"owner_cancel_booking":
{ Args: { "p_booking_id": string,"p_note"?: string,"p_reason": Database["public"]['Enums']["cancel_reason"] }; Returns: undefined
                           },
"owner_confirm_payment":
{ Args: { "p_booking_id": string }; Returns: undefined
                           },
"owner_create_open_play":
{ Args: { "p_court_id": string,"p_description"?: string,"p_hours": number,"p_max_players": number,"p_price_per_person": number,"p_skill_level"?: Database["public"]['Enums']["skill_level"],"p_starts_at": string,"p_title": string }; Returns: string
                           },
"owner_decide_booking":
{ Args: { "p_booking_id": string,"p_decision": string,"p_reason"?: string }; Returns: Database["public"]['Enums']["booking_status"]
                           },
"owner_mark_no_show":
{ Args: { "p_booking_id": string,"p_no_show"?: boolean }; Returns: undefined
                           },
"owner_reject_payment":
{ Args: { "p_booking_id": string,"p_note": string }; Returns: undefined
                           },
"owner_remove_walk_in":
{ Args: { "p_id": string }; Returns: undefined
                           },
"owner_delete_review_reply":
{ Args: { "p_review_id": string }; Returns: undefined
                           },
"owner_reply_review":
{ Args: { "p_reply": string,"p_review_id": string }; Returns: undefined
                           },
"owner_unmark_payment":
{ Args: { "p_booking_id": string }; Returns: undefined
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
"payment_booking_for_owner":
{ Args: { "p_booking_id": string }; Returns: {
              "booked_by": string,
"cancel_note": string | null,
"cancel_reason": Database["public"]['Enums']["cancel_reason"] | null,
"cancelled_at": string | null,
"closure_id": string | null,
"court_id": string,
"created_at": string,
"decided_at": string | null,
"decided_by": string | null,
"display_name": string | null,
"during": unknown,
"ends_at": string,
"hours": number,
"id": string,
"is_no_show": boolean,
"is_open_play": boolean,
"no_show_marked_at": string | null,
"original_ends_at": string | null,
"original_total": number | null,
"paid_confirmed_at": string | null,
"payment_method": Database["public"]['Enums']["payment_method"],
"payment_note": string | null,"payment_player_note": string | null,
"payment_proof_path": string | null,
"payment_reference": string | null,
"payment_status": Database["public"]['Enums']["payment_status"],
"payment_submitted_at": string | null,
"price_breakdown": NonNullable<Json>,
"rejection_reason": string | null,
"respond_by": string | null,
"starts_at": string,
"status": Database["public"]['Enums']["booking_status"],
"total_amount": number,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "bookings"
        isOneToOne: true
        isSetofReturn: false
      } },
"payment_proof_access":
{ Args: { "p_name": string,"p_write": boolean }; Returns: boolean
                           },
"peso_label":
{ Args: { "p_amount": number }; Returns: string
                           },
"player_cancel_booking":
{ Args: { "p_booking_id": string }; Returns: undefined
                           },
"player_payment_record":
{ Args: { "p_user_id": string }; Returns: {
              "no_shows": number,"unpaid_past": number
            }[]
                           },
"quote_booking":
{ Args: { "p_court_id": string,"p_hours": number,"p_starts_at": string }; Returns: Json
                           },
"reject_owner_application":
{ Args: { "p_id": string,"p_note": string }; Returns: undefined
                           },
"remove_open_play_player":
{ Args: { "p_session_id": string,"p_user_id": string }; Returns: undefined
                           },
"save_push_subscription":
{ Args: { "p_auth": string,"p_endpoint": string,"p_p256dh": string,"p_user_agent"?: string }; Returns: undefined
                           },
"search_available_courts":
{ Args: { "p_date": string,"p_hours": number,"p_indoor"?: boolean,"p_lights"?: boolean,"p_max_total"?: number,"p_start_hour": number,"p_venue_id"?: string }; Returns: {
              "barangay": string,"court_id": string,"court_name": string,"cover_path": string,"ends_at": string,"has_lights": boolean,"hours": number,"is_indoor": boolean,"max_rate": number,"min_rate": number,"starts_at": string,"surface": string,"total": number,"venue_id": string,"venue_name": string,"venue_slug": string
            }[]
                           },
"send_booking_reminders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"send_payment_due_notices":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"send_test_notification":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"set_court_schedule":
{ Args: { "p_court_id": string,"p_hours": Json,"p_rates": Json }; Returns: undefined
                           },
"set_open_play_closed":
{ Args: { "p_closed": boolean,"p_session_id": string }; Returns: undefined
                           },
"set_venue_schedule":
{ Args: { "p_hours": Json,"p_rates": Json,"p_venue_id": string }; Returns: number
                           },
"sheet_sync_tick":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"skill_level_label":
{ Args: { "p_level": Database["public"]['Enums']["skill_level"] }; Returns: string
                           },
"submit_owner_application":
{ Args: { "p_business_name": string,"p_contact_number": string,"p_document_path"?: string,"p_venue_address": string }; Returns: string
                           },
"submit_payment_proof":
{ Args: { "p_booking_id": string,"p_note"?: string,"p_proof_path": string,"p_reference": string }; Returns: undefined
                           },
"submit_problem_report":
{ Args: { "p_app_version"?: string,"p_description": string,"p_diagnostics"?: Json,"p_page_path": string,"p_sender_hash": string,"p_user_id"?: string }; Returns: string
                           },
"submit_venue_review":
{ Args: { "p_comment"?: string,"p_rating": number,"p_venue_id": string }; Returns: string
                           },
"update_open_play":
{ Args: { "p_description"?: string,"p_max_players": number,"p_price_per_person": number,"p_session_id": string,"p_skill_level"?: Database["public"]['Enums']["skill_level"],"p_title": string }; Returns: undefined
                           },
"update_owner_application":
{ Args: { "p_business_name": string,"p_contact_number": string,"p_document_path"?: string,"p_venue_address": string }; Returns: undefined
                           },
"venue_is_public":
{ Args: { "p_venue_id": string }; Returns: boolean
                           },
"venue_rating":
{ Args: { "p_venue_id": string }; Returns: {
              "avg_rating": number,"review_count": number
            }[]
                           },
"withdraw_owner_application":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           }
          }
          Enums: {
            "application_status": "pending"|"approved"|"rejected","booking_status": "pending"|"accepted"|"auto_accepted"|"rejected"|"cancelled_by_player"|"cancelled_by_owner","cancel_reason": "rain"|"maintenance"|"private_event"|"emergency"|"other","notification_type": "booking_request"|"booking_auto_accepted"|"booking_accepted"|"booking_rejected"|"booking_cancelled_by_player"|"booking_cancelled_by_owner"|"booking_reminder"|"payment_proof_submitted"|"payment_confirmed"|"payment_rejected"|"open_play_joined"|"open_play_left"|"open_play_full"|"open_play_cancelled"|"review_new"|"application_submitted"|"application_approved"|"application_rejected"|"test"|"venue_suspended"|"venue_restored"|"venue_deleted"|"booking_window_opened"|"problem_reported"|"payment_due"|"open_play_updated"|"open_play_removed","open_play_status": "open"|"full"|"cancelled"|"completed","payment_method": "gcash_qr"|"pay_at_venue","payment_status": "unpaid"|"proof_submitted"|"paid"|"not_applicable","sheet_link_status": "verifying"|"active","skill_level": "beginner"|"intermediate"|"advanced"|"all","user_role": "player"|"owner"|"admin"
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
            "application_status": ["pending", "approved", "rejected"],"booking_status": ["pending", "accepted", "auto_accepted", "rejected", "cancelled_by_player", "cancelled_by_owner"],"cancel_reason": ["rain", "maintenance", "private_event", "emergency", "other"],"notification_type": ["booking_request", "booking_auto_accepted", "booking_accepted", "booking_rejected", "booking_cancelled_by_player", "booking_cancelled_by_owner", "booking_reminder", "payment_proof_submitted", "payment_confirmed", "payment_rejected", "open_play_joined", "open_play_left", "open_play_full", "open_play_cancelled", "review_new", "application_submitted", "application_approved", "application_rejected", "test", "venue_suspended", "venue_restored", "venue_deleted", "booking_window_opened", "problem_reported", "payment_due", "open_play_updated", "open_play_removed"],"open_play_status": ["open", "full", "cancelled", "completed"],"payment_method": ["gcash_qr", "pay_at_venue"],"payment_status": ["unpaid", "proof_submitted", "paid", "not_applicable"],"sheet_link_status": ["verifying", "active"],"skill_level": ["beginner", "intermediate", "advanced", "all"],"user_role": ["player", "owner", "admin"]
          }
        }
} as const
