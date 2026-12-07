export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      audit_events: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: Json | null
          entity: string
          entity_id: string | null
          id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          entity: string
          entity_id?: string | null
          id?: string
          workspace_id?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          entity?: string
          entity_id?: string | null
          id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_events_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_assignments: {
        Row: {
          area: Database["public"]["Enums"]["work_area"]
          created_at: string
          creator_id: string
          id: string
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          area: Database["public"]["Enums"]["work_area"]
          created_at?: string
          creator_id: string
          id?: string
          user_id: string
          workspace_id?: string
        }
        Update: {
          area?: Database["public"]["Enums"]["work_area"]
          created_at?: string
          creator_id?: string
          id?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_assignments_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_assignments_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_private_details: {
        Row: {
          creator_id: string
          internal_notes: string | null
          internal_photo_path: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          creator_id: string
          internal_notes?: string | null
          internal_photo_path?: string | null
          workspace_id?: string
        }
        Update: {
          creator_id?: string
          internal_notes?: string | null
          internal_photo_path?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_private_details_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: true
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_private_details_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      creators: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          legal_name: string | null
          objectives: string | null
          positioning: string | null
          social_links: NonNullable<Json>
          stage_name: string
          status: Database["public"]["Enums"]["creator_status"]
          updated_at: string
          user_id: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          legal_name?: string | null
          objectives?: string | null
          positioning?: string | null
          social_links?: NonNullable<Json>
          stage_name: string
          status?: Database["public"]["Enums"]["creator_status"]
          updated_at?: string
          user_id?: string | null
          workspace_id?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          legal_name?: string | null
          objectives?: string | null
          positioning?: string | null
          social_links?: NonNullable<Json>
          stage_name?: string
          status?: Database["public"]["Enums"]["creator_status"]
          updated_at?: string
          user_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "creators_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_log_tasks: {
        Row: {
          execution_id: string
          log_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          execution_id: string
          log_id: string
          workspace_id?: string
        }
        Update: {
          execution_id?: string
          log_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_log_tasks_execution_id_fkey"
            columns: ["execution_id"]
            isOneToOne: false
            referencedRelation: "task_executions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_log_tasks_log_id_fkey"
            columns: ["log_id"]
            isOneToOne: false
            referencedRelation: "daily_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_log_tasks_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_logs: {
        Row: {
          accomplishments: string | null
          area: Database["public"]["Enums"]["work_area"] | null
          blocker_resolved_at: string | null
          blocker_resolved_by: string | null
          blockers: string | null
          created_at: string
          creator_id: string | null
          edited_at: string | null
          focus_seconds_device: number | null
          id: string
          log_date: string
          metrics: NonNullable<Json>
          next_priorities: string | null
          status: string
          submitted_at: string | null
          updated_at: string
          user_id: string
          work_completed: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          accomplishments?: string | null
          area?: Database["public"]["Enums"]["work_area"] | null
          blocker_resolved_at?: string | null
          blocker_resolved_by?: string | null
          blockers?: string | null
          created_at?: string
          creator_id?: string | null
          edited_at?: string | null
          focus_seconds_device?: number | null
          id?: string
          log_date: string
          metrics?: NonNullable<Json>
          next_priorities?: string | null
          status?: string
          submitted_at?: string | null
          updated_at?: string
          user_id: string
          work_completed?: string | null
          workspace_id?: string
        }
        Update: {
          accomplishments?: string | null
          area?: Database["public"]["Enums"]["work_area"] | null
          blocker_resolved_at?: string | null
          blocker_resolved_by?: string | null
          blockers?: string | null
          created_at?: string
          creator_id?: string | null
          edited_at?: string | null
          focus_seconds_device?: number | null
          id?: string
          log_date?: string
          metrics?: NonNullable<Json>
          next_priorities?: string | null
          status?: string
          submitted_at?: string | null
          updated_at?: string
          user_id?: string
          work_completed?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_logs_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_logs_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_sync_runs: {
        Row: {
          actor_id: string | null
          error: string | null
          fetched: number
          finished_at: string | null
          id: string
          inserted: number
          ok: boolean | null
          provider: string
          started_at: string
          trigger: string
          updated: number
          voided: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          error?: string | null
          fetched?: number
          finished_at?: string | null
          id?: string
          inserted?: number
          ok?: boolean | null
          provider: string
          started_at?: string
          trigger: string
          updated?: number
          voided?: number
          workspace_id?: string
        }
        Update: {
          actor_id?: string | null
          error?: string | null
          fetched?: number
          finished_at?: string | null
          id?: string
          inserted?: number
          ok?: boolean | null
          provider?: string
          started_at?: string
          trigger?: string
          updated?: number
          voided?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "integration_sync_runs_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          accepted_at: string | null
          areas: Database["public"]["Enums"]["work_area"][]
          created_at: string
          created_by: string
          creator_id: string | null
          delivery_error: string | null
          delivery_method: string | null
          delivery_status: string
          email: string
          expires_at: string
          id: string
          last_sent_at: string | null
          recovery_user_id: string | null
          revoked_at: string | null
          role: Database["public"]["Enums"]["app_role"]
          token_hash: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          areas?: Database["public"]["Enums"]["work_area"][]
          created_at?: string
          created_by?: string
          creator_id?: string | null
          delivery_error?: string | null
          delivery_method?: string | null
          delivery_status?: string
          email: string
          expires_at?: string
          id?: string
          last_sent_at?: string | null
          recovery_user_id?: string | null
          revoked_at?: string | null
          role: Database["public"]["Enums"]["app_role"]
          token_hash: string
          workspace_id?: string
        }
        Update: {
          accepted_at?: string | null
          areas?: Database["public"]["Enums"]["work_area"][]
          created_at?: string
          created_by?: string
          creator_id?: string | null
          delivery_error?: string | null
          delivery_method?: string | null
          delivery_status?: string
          email?: string
          expires_at?: string
          id?: string
          last_sent_at?: string | null
          recovery_user_id?: string | null
          revoked_at?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          token_hash?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitations_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_recovery_user_id_fkey"
            columns: ["recovery_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          enabled: boolean
          paused_until: string | null
          quiet_end: number
          quiet_start: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          paused_until?: string | null
          quiet_end?: number
          quiet_start?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          enabled?: boolean
          paused_until?: string | null
          quiet_end?: number
          quiet_start?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          dedupe_key: string | null
          id: string
          link: string | null
          read_at: string | null
          title: string
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          dedupe_key?: string | null
          id?: string
          link?: string | null
          read_at?: string | null
          title: string
          user_id: string
          workspace_id?: string
        }
        Update: {
          body?: string | null
          created_at?: string
          dedupe_key?: string | null
          id?: string
          link?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      onlymonster_accounts: {
        Row: {
          agency_share_pct: number | null
          created_at: string
          creator_id: string | null
          currency: string
          id: string
          last_synced_at: string | null
          name: string | null
          platform: string
          platform_account_id: string
          updated_at: string
          username: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          agency_share_pct?: number | null
          created_at?: string
          creator_id?: string | null
          currency?: string
          id: string
          last_synced_at?: string | null
          name?: string | null
          platform: string
          platform_account_id: string
          updated_at?: string
          username?: string | null
          workspace_id?: string
        }
        Update: {
          agency_share_pct?: number | null
          created_at?: string
          creator_id?: string | null
          currency?: string
          id?: string
          last_synced_at?: string | null
          name?: string | null
          platform?: string
          platform_account_id?: string
          updated_at?: string
          username?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "onlymonster_accounts_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onlymonster_accounts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_admins: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          access_revoked_at: string | null
          active_workspace_id: string | null
          availability: string | null
          avatar_url: string | null
          created_at: string
          description: string | null
          email: string | null
          full_name: string | null
          id: string
          locale: string | null
          membership_removed_at: string | null
          nickname: string | null
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_revoked_at?: string | null
          active_workspace_id?: string | null
          availability?: string | null
          avatar_url?: string | null
          created_at?: string
          description?: string | null
          email?: string | null
          full_name?: string | null
          id: string
          locale?: string | null
          membership_removed_at?: string | null
          nickname?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          access_revoked_at?: string | null
          active_workspace_id?: string | null
          availability?: string | null
          avatar_url?: string | null
          created_at?: string
          description?: string | null
          email?: string | null
          full_name?: string | null
          id?: string
          locale?: string | null
          membership_removed_at?: string | null
          nickname?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_active_workspace_id_fkey"
            columns: ["active_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_ok_at: string | null
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_ok_at?: string | null
          p256dh: string
          user_agent?: string | null
          user_id?: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_ok_at?: string | null
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      task_comments: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          task_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string
          body: string
          created_at?: string
          id?: string
          task_id: string
          workspace_id?: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          task_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_comments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_comments_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      task_execution_events: {
        Row: {
          action: string
          actor_id: string | null
          body: string | null
          created_at: string
          execution_id: string
          id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          body?: string | null
          created_at?: string
          execution_id: string
          id?: string
          workspace_id?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          body?: string | null
          created_at?: string
          execution_id?: string
          id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_execution_events_execution_id_fkey"
            columns: ["execution_id"]
            isOneToOne: false
            referencedRelation: "task_executions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_execution_events_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      task_executions: {
        Row: {
          archived_at: string | null
          block_id: string | null
          completed_at: string | null
          created_at: string
          creator_id: string | null
          description: string | null
          due_time: string | null
          id: string
          occurrence_date: string | null
          owner_id: string | null
          priority: Database["public"]["Enums"]["task_priority"]
          purged_at: string | null
          recurring: boolean
          revision_id: string | null
          scheduled_date: string | null
          skip_reason: string | null
          skip_state: string
          sort_order: number | null
          status: string
          task_id: string
          title: string
          trashed_by_series: boolean
          visible_to_creator: boolean
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          block_id?: string | null
          completed_at?: string | null
          created_at?: string
          creator_id?: string | null
          description?: string | null
          due_time?: string | null
          id?: string
          occurrence_date?: string | null
          owner_id?: string | null
          priority?: Database["public"]["Enums"]["task_priority"]
          purged_at?: string | null
          recurring?: boolean
          revision_id?: string | null
          scheduled_date?: string | null
          skip_reason?: string | null
          skip_state?: string
          sort_order?: number | null
          status?: string
          task_id: string
          title: string
          trashed_by_series?: boolean
          visible_to_creator?: boolean
          workspace_id?: string
        }
        Update: {
          archived_at?: string | null
          block_id?: string | null
          completed_at?: string | null
          created_at?: string
          creator_id?: string | null
          description?: string | null
          due_time?: string | null
          id?: string
          occurrence_date?: string | null
          owner_id?: string | null
          priority?: Database["public"]["Enums"]["task_priority"]
          purged_at?: string | null
          recurring?: boolean
          revision_id?: string | null
          scheduled_date?: string | null
          skip_reason?: string | null
          skip_state?: string
          sort_order?: number | null
          status?: string
          task_id?: string
          title?: string
          trashed_by_series?: boolean
          visible_to_creator?: boolean
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_executions_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "task_time_blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_executions_revision_id_fkey"
            columns: ["revision_id"]
            isOneToOne: false
            referencedRelation: "task_revisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_executions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_executions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      task_revisions: {
        Row: {
          created_at: string
          creator_id: string | null
          description: string | null
          due_time: string | null
          effective_from: string
          effective_until: string | null
          enabled: boolean
          id: string
          owner_id: string | null
          priority: Database["public"]["Enums"]["task_priority"]
          recurrence: string
          task_id: string
          title: string
          visible_to_creator: boolean
          weekdays: number[]
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_id?: string | null
          description?: string | null
          due_time?: string | null
          effective_from: string
          effective_until?: string | null
          enabled?: boolean
          id?: string
          owner_id?: string | null
          priority: Database["public"]["Enums"]["task_priority"]
          recurrence: string
          task_id: string
          title: string
          visible_to_creator?: boolean
          weekdays?: number[]
          workspace_id?: string
        }
        Update: {
          created_at?: string
          creator_id?: string | null
          description?: string | null
          due_time?: string | null
          effective_from?: string
          effective_until?: string | null
          enabled?: boolean
          id?: string
          owner_id?: string | null
          priority?: Database["public"]["Enums"]["task_priority"]
          recurrence?: string
          task_id?: string
          title?: string
          visible_to_creator?: boolean
          weekdays?: number[]
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_revisions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_revisions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      task_time_blocks: {
        Row: {
          created_at: string
          end_time: string
          id: string
          label: string
          position: number
          sort_mode: string
          start_time: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_time: string
          id?: string
          label: string
          position?: number
          sort_mode?: string
          start_time: string
          workspace_id?: string
        }
        Update: {
          created_at?: string
          end_time?: string
          id?: string
          label?: string
          position?: number
          sort_mode?: string
          start_time?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_time_blocks_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          archived_at: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          creator_id: string | null
          dedupe_key: string | null
          description: string | null
          due_date: string | null
          due_time: string | null
          estimated_minutes: number | null
          id: string
          member_type: string | null
          owner_id: string | null
          priority: Database["public"]["Enums"]["task_priority"]
          recurrence: string
          recurrence_state: string
          source: string
          status: Database["public"]["Enums"]["task_status"]
          title: string
          trashed_at: string | null
          trashed_by: string | null
          updated_at: string
          visible_to_creator: boolean
          weekdays: number[]
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          creator_id?: string | null
          dedupe_key?: string | null
          description?: string | null
          due_date?: string | null
          due_time?: string | null
          estimated_minutes?: number | null
          id?: string
          member_type?: string | null
          owner_id?: string | null
          priority?: Database["public"]["Enums"]["task_priority"]
          recurrence?: string
          recurrence_state?: string
          source?: string
          status?: Database["public"]["Enums"]["task_status"]
          title: string
          trashed_at?: string | null
          trashed_by?: string | null
          updated_at?: string
          visible_to_creator?: boolean
          weekdays?: number[]
          workspace_id?: string
        }
        Update: {
          archived_at?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          creator_id?: string | null
          dedupe_key?: string | null
          description?: string | null
          due_date?: string | null
          due_time?: string | null
          estimated_minutes?: number | null
          id?: string
          member_type?: string | null
          owner_id?: string | null
          priority?: Database["public"]["Enums"]["task_priority"]
          recurrence?: string
          recurrence_state?: string
          source?: string
          status?: Database["public"]["Enums"]["task_status"]
          title?: string
          trashed_at?: string | null
          trashed_by?: string | null
          updated_at?: string
          visible_to_creator?: boolean
          weekdays?: number[]
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          agency_share_pct: number | null
          amount: number
          archived_at: string | null
          category: string
          created_at: string
          created_by: string | null
          creator_id: string | null
          currency: string
          deduct_from_agency_cut: boolean
          description: string | null
          external_account_id: string | null
          external_platform: string | null
          external_ref: string | null
          external_status: string | null
          external_synced_at: string | null
          external_type: string | null
          fee_amount: number | null
          gross_amount: number | null
          id: string
          kind: Database["public"]["Enums"]["txn_kind"]
          occurred_at: string | null
          occurred_on: string
          shared_with_creator: boolean
          source: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          agency_share_pct?: number | null
          amount: number
          archived_at?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          creator_id?: string | null
          currency?: string
          deduct_from_agency_cut?: boolean
          description?: string | null
          external_account_id?: string | null
          external_platform?: string | null
          external_ref?: string | null
          external_status?: string | null
          external_synced_at?: string | null
          external_type?: string | null
          fee_amount?: number | null
          gross_amount?: number | null
          id?: string
          kind: Database["public"]["Enums"]["txn_kind"]
          occurred_at?: string | null
          occurred_on?: string
          shared_with_creator?: boolean
          source?: string
          updated_at?: string
          workspace_id?: string
        }
        Update: {
          agency_share_pct?: number | null
          amount?: number
          archived_at?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          creator_id?: string | null
          currency?: string
          deduct_from_agency_cut?: boolean
          description?: string | null
          external_account_id?: string | null
          external_platform?: string | null
          external_ref?: string | null
          external_status?: string | null
          external_synced_at?: string | null
          external_type?: string | null
          fee_amount?: number | null
          gross_amount?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["txn_kind"]
          occurred_at?: string | null
          occurred_on?: string
          shared_with_creator?: boolean
          source?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      user_areas: {
        Row: {
          area: Database["public"]["Enums"]["work_area"]
          created_at: string
          id: string
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          area: Database["public"]["Enums"]["work_area"]
          created_at?: string
          id?: string
          user_id: string
          workspace_id?: string
        }
        Update: {
          area?: Database["public"]["Enums"]["work_area"]
          created_at?: string
          id?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_areas_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
          workspace_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      work_schedules: {
        Row: {
          updated_at: string
          user_id: string
          weekdays: number[]
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          updated_at?: string
          user_id: string
          weekdays?: number[]
          workspace_id?: string
        }
        Update: {
          updated_at?: string
          user_id?: string
          weekdays?: number[]
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_schedules_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_members: {
        Row: {
          access_revoked_at: string | null
          created_at: string
          id: string
          membership_removed_at: string | null
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          access_revoked_at?: string | null
          created_at?: string
          id?: string
          membership_removed_at?: string | null
          user_id: string
          workspace_id: string
        }
        Update: {
          access_revoked_at?: string | null
          created_at?: string
          id?: string
          membership_removed_at?: string | null
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspaces: {
        Row: {
          created_at: string
          id: string
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          name: string
          slug: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _link_creator_from_invitation: {
        Args: { _invitation_id: string; _user_id: string }
        Returns: string
      }
      _normalize_email_address: { Args: { _email: string }; Returns: string }
      accept_invitation: { Args: { _token_hash: string }; Returns: boolean }
      active_workspace: { Args: Record<PropertyKey, never>; Returns: string }
      archive_task_executions: {
        Args: {
          _completed_only?: boolean
          _confirm_count: number
          _ids: string[]
        }
        Returns: number
      }
      can_access_creator: { Args: { _creator_id: string }; Returns: boolean }
      can_read_execution: { Args: { _id: string }; Returns: boolean }
      can_see_task: { Args: { _task_id: string }; Returns: boolean }
      claim_first_executive: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      complete_pending_invitation: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      create_invitation: {
        Args: {
          _areas?: Database["public"]["Enums"]["work_area"][]
          _email: string
          _role: Database["public"]["Enums"]["app_role"]
          _token_hash: string
        }
        Returns: Json
      }
      create_recovery_invitation: {
        Args: {
          _areas?: Database["public"]["Enums"]["work_area"][]
          _reason?: string
          _role: Database["public"]["Enums"]["app_role"]
          _token_hash: string
          _user_id: string
        }
        Returns: Json
      }
      creator_in_active_ws: { Args: { _folder: string }; Returns: boolean }
      creator_portal_finance: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      creator_portal_tasks: {
        Args: { _from: string; _to: string }
        Returns: Json
      }
      creator_set_task_status: {
        Args: {
          _status: Database["public"]["Enums"]["task_status"]
          _task_id: string
        }
        Returns: undefined
      }
      daily_log_team: { Args: Record<PropertyKey, never>; Returns: Json }
      delete_expense: { Args: { _id: string }; Returns: string }
      delete_transaction: { Args: { _id: string }; Returns: string }
      executives_exist: { Args: Record<PropertyKey, never>; Returns: boolean }
      get_invitation_status: { Args: { _token_hash: string }; Returns: Json }
      get_my_locale: { Args: Record<PropertyKey, never>; Returns: string }
      has_area: {
        Args: { _area: Database["public"]["Enums"]["work_area"] }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_active_member: { Args: { _user_id: string }; Returns: boolean }
      is_executive: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_own_creator: { Args: { _creator_id: string }; Returns: boolean }
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_ws_active_member: {
        Args: { _user_id: string; _ws: string }
        Returns: boolean
      }
      is_ws_member_of: {
        Args: { _user_id: string; _ws: string }
        Returns: boolean
      }
      materialize_task_executions: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      move_task_execution: {
        Args: {
          _date?: string
          _id: string
          _occurrence_date: string
          _task_id: string
          _time: string
        }
        Returns: string
      }
      my_workspaces: { Args: Record<PropertyKey, never>; Returns: Json }
      place_task_execution: {
        Args: {
          _before_id?: string
          _block_id: string
          _id: string
          _occurrence_date: string
          _task_id: string
        }
        Returns: string
      }
      post_creator_payout: {
        Args: {
          _amount: number
          _category: string
          _creator_id: string
          _currency: string
          _description?: string
          _external_ref?: string
          _id: string
          _occurred_on: string
          _shared_with_creator?: boolean
        }
        Returns: string
      }
      purge_task_executions: {
        Args: { _confirm_count: number; _ids: string[] }
        Returns: number
      }
      purge_tasks: {
        Args: { _confirm_count: number; _ids: string[] }
        Returns: number
      }
      push_reminder_candidates: {
        Args: Record<PropertyKey, never>
        Returns: {
          assigned_at: string
          deadline: string
          execution_id: string
          quiet_end: number
          quiet_start: number
          title: string
          user_id: string
        }[]
      }
      remove_team_member: { Args: { _user_id: string }; Returns: boolean }
      reorder_task_executions: { Args: { _ids: string[] }; Returns: number }
      resolve_creator_link: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      resolve_daily_log_blocker: { Args: { _id: string }; Returns: undefined }
      restore_task_executions: {
        Args: { _confirm_count: number; _ids: string[] }
        Returns: number
      }
      restore_task_series: { Args: { _task_id: string }; Returns: number }
      revoke_invitation: { Args: { _id: string }; Returns: boolean }
      revoke_team_member_access: {
        Args: { _user_id: string }
        Returns: boolean
      }
      save_daily_log: {
        Args: {
          _date: string
          _execution_ids: string[]
          _fields: Json
          _submit: boolean
        }
        Returns: string
      }
      save_task_configuration: {
        Args: { _config: Json; _task_id: string }
        Returns: string
      }
      set_active_workspace: { Args: { _workspace_id: string }; Returns: string }
      set_execution_priority: {
        Args: {
          _id: string
          _occurrence_date: string
          _priority: Database["public"]["Enums"]["task_priority"]
          _task_id: string
        }
        Returns: string
      }
      set_my_locale: { Args: { _locale: string }; Returns: undefined }
      set_task_estimate: {
        Args: { _minutes: number; _task_id: string }
        Returns: undefined
      }
      set_workspace_access: {
        Args: {
          _enabled: boolean
          _role?: Database["public"]["Enums"]["app_role"]
          _user_id: string
          _workspace_id: string
        }
        Returns: boolean
      }
      sync_my_portal_notifications: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      task_agenda: { Args: { _date: string }; Returns: Json }
      task_execution_action: {
        Args: { _action: string; _body?: string; _id: string }
        Returns: undefined
      }
      task_future_action: {
        Args: {
          _action: string
          _body?: string
          _date: string
          _task_id: string
        }
        Returns: string
      }
      task_resolve_execution: {
        Args: { _date: string; _task_id: string }
        Returns: string
      }
      trash_task_series: { Args: { _task_id: string }; Returns: number }
      venuz_begin_sync: {
        Args: { _actor: string; _trigger: string }
        Returns: string
      }
      venuz_upsert_transactions: { Args: { _rows: Json }; Returns: Json }
      workspace_access_matrix: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
    }
    Enums: {
      app_role: "executive" | "employee" | "creator" | "partner"
      creator_status: "lead" | "onboarding" | "active" | "paused" | "offboarded"
      task_priority: "low" | "medium" | "high" | "critical"
      task_status: "todo" | "in_progress" | "blocked" | "review" | "done"
      txn_kind: "revenue" | "expense" | "payout"
      work_area:
        | "marketing"
        | "sharing"
        | "operations"
        | "creator_management"
        | "chatting"
        | "creator_manager"
        | "admin"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["executive", "employee", "creator", "partner"],
      creator_status: ["lead", "onboarding", "active", "paused", "offboarded"],
      task_priority: ["low", "medium", "high", "critical"],
      task_status: ["todo", "in_progress", "blocked", "review", "done"],
      txn_kind: ["revenue", "expense", "payout"],
      work_area: [
        "marketing",
        "sharing",
        "operations",
        "creator_management",
        "chatting",
        "creator_manager",
        "admin",
      ],
    },
  },
} as const
