
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "bookings": {
                  Row: {
                    "booked_by": string,"cancel_note": string | null,"cancel_reason": Database["public"]['Enums']["cancel_reason"] | null,"cancelled_at": string | null,"closure_id": string | null,"court_id": string,"created_at": string,"decided_at": string | null,"decided_by": string | null,"during": unknown,"ends_at": string,"hours": number,"id": string,"is_no_show": boolean,"is_open_play": boolean,"no_show_marked_at": string | null,"paid_confirmed_at": string | null,"payment_method": Database["public"]['Enums']["payment_method"],"payment_note": string | null,"payment_proof_path": string | null,"payment_reference": string | null,"payment_status": Database["public"]['Enums']["payment_status"],"payment_submitted_at": string | null,"price_breakdown": NonNullable<Json>,"rejection_reason": string | null,"respond_by": string | null,"starts_at": string,"status": Database["public"]['Enums']["booking_status"],"total_amount": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "booked_by": string,"cancel_note"?: string | null,"cancel_reason"?: Database["public"]['Enums']["cancel_reason"] | null,"cancelled_at"?: string | null,"closure_id"?: string | null,"court_id": string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"during"?: never,"ends_at": string,"hours": number,"id"?: string,"is_no_show"?: boolean,"is_open_play"?: boolean,"no_show_marked_at"?: string | null,"paid_confirmed_at"?: string | null,"payment_method": Database["public"]['Enums']["payment_method"],"payment_note"?: string | null,"payment_proof_path"?: string | null,"payment_reference"?: string | null,"payment_status"?: Database["public"]['Enums']["payment_status"],"payment_submitted_at"?: string | null,"price_breakdown": NonNullable<Json>,"rejection_reason"?: string | null,"respond_by"?: string | null,"starts_at": string,"status"?: Database["public"]['Enums']["booking_status"],"total_amount": number,"updated_at"?: string
                  }
                  Update: {
                    "booked_by"?: string,"cancel_note"?: string | null,"cancel_reason"?: Database["public"]['Enums']["cancel_reason"] | null,"cancelled_at"?: string | null,"closure_id"?: string | null,"court_id"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"during"?: never,"ends_at"?: string,"hours"?: number,"id"?: string,"is_no_show"?: boolean,"is_open_play"?: boolean,"no_show_marked_at"?: string | null,"paid_confirmed_at"?: string | null,"payment_method"?: Database["public"]['Enums']["payment_method"],"payment_note"?: string | null,"payment_proof_path"?: string | null,"payment_reference"?: string | null,"payment_status"?: Database["public"]['Enums']["payment_status"],"payment_submitted_at"?: string | null,"price_breakdown"?: NonNullable<Json>,"rejection_reason"?: string | null,"respond_by"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["booking_status"],"total_amount"?: number,"updated_at"?: string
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
"closure_conflicts":
{ Args: { "p_court_ids": (string)[],"p_ends_at": string,"p_starts_at": string,"p_venue_id": string }; Returns: number
                           },
"closure_targets":
{ Args: { "p_court_ids": (string)[],"p_ends_at": string,"p_starts_at": string,"p_venue_id": string }; Returns: (string)[]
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
{ Args: { "p_court_id": string,"p_hours": number,"p_payment_method": Database["public"]['Enums']["payment_method"],"p_starts_at": string }; Returns: string
                           },
"create_closure":
{ Args: { "p_court_ids": (string)[],"p_ends_at": string,"p_note"?: string,"p_reason": Database["public"]['Enums']["cancel_reason"],"p_starts_at": string,"p_venue_id": string }; Returns: Json
                           },
"current_user_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["user_role"]
                           },
"delete_closure":
{ Args: { "p_closure_id": string }; Returns: undefined
                           },
"effective_booking_status":
{ Args: { "p_respond_by": string,"p_status": Database["public"]['Enums']["booking_status"] }; Returns: Database["public"]['Enums']["booking_status"]
                           },
"get_court_week":
{ Args: { "p_court_id": string,"p_week_start": string }; Returns: {
              "closed_reason": string,"day": string,"hour": number,"is_mine": boolean,"rate": number,"slot_start": string,"state": string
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
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_owner":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_player_of_mine":
{ Args: { "p_user_id": string }; Returns: boolean
                           },
"notify":
{ Args: { "p_body": string,"p_booking_id"?: string,"p_link"?: string,"p_title": string,"p_type": Database["public"]['Enums']["notification_type"],"p_user_id": string }; Returns: undefined
                           },
"owner_cancel_booking":
{ Args: { "p_booking_id": string,"p_note"?: string,"p_reason": Database["public"]['Enums']["cancel_reason"] }; Returns: undefined
                           },
"owner_confirm_payment":
{ Args: { "p_booking_id": string }; Returns: undefined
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
"during": unknown,
"ends_at": string,
"hours": number,
"id": string,
"is_no_show": boolean,
"is_open_play": boolean,
"no_show_marked_at": string | null,
"paid_confirmed_at": string | null,
"payment_method": Database["public"]['Enums']["payment_method"],
"payment_note": string | null,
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
"send_test_notification":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"set_court_schedule":
{ Args: { "p_court_id": string,"p_hours": Json,"p_rates": Json }; Returns: undefined
                           },
"submit_owner_application":
{ Args: { "p_business_name": string,"p_contact_number": string,"p_document_path"?: string,"p_venue_address": string }; Returns: string
                           },
"submit_payment_proof":
{ Args: { "p_booking_id": string,"p_proof_path": string,"p_reference": string }; Returns: undefined
                           },
"venue_is_public":
{ Args: { "p_venue_id": string }; Returns: boolean
                           }
          }
          Enums: {
            "application_status": "pending"|"approved"|"rejected","booking_status": "pending"|"accepted"|"auto_accepted"|"rejected"|"cancelled_by_player"|"cancelled_by_owner","cancel_reason": "rain"|"maintenance"|"private_event"|"emergency"|"other","notification_type": "booking_request"|"booking_auto_accepted"|"booking_accepted"|"booking_rejected"|"booking_cancelled_by_player"|"booking_cancelled_by_owner"|"booking_reminder"|"payment_proof_submitted"|"payment_confirmed"|"payment_rejected"|"open_play_joined"|"open_play_left"|"open_play_full"|"open_play_cancelled"|"review_new"|"application_submitted"|"application_approved"|"application_rejected"|"test","payment_method": "gcash_qr"|"pay_at_venue","payment_status": "unpaid"|"proof_submitted"|"paid"|"not_applicable","user_role": "player"|"owner"|"admin"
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
            "application_status": ["pending", "approved", "rejected"],"booking_status": ["pending", "accepted", "auto_accepted", "rejected", "cancelled_by_player", "cancelled_by_owner"],"cancel_reason": ["rain", "maintenance", "private_event", "emergency", "other"],"notification_type": ["booking_request", "booking_auto_accepted", "booking_accepted", "booking_rejected", "booking_cancelled_by_player", "booking_cancelled_by_owner", "booking_reminder", "payment_proof_submitted", "payment_confirmed", "payment_rejected", "open_play_joined", "open_play_left", "open_play_full", "open_play_cancelled", "review_new", "application_submitted", "application_approved", "application_rejected", "test"],"payment_method": ["gcash_qr", "pay_at_venue"],"payment_status": ["unpaid", "proof_submitted", "paid", "not_applicable"],"user_role": ["player", "owner", "admin"]
          }
        }
} as const
