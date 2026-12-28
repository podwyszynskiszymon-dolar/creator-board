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
    PostgrestVersion: "17.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      activity_log: {
        Row: {
          action: string
          actor: Database["public"]["Enums"]["actor"]
          actor_id: string | null
          after: Json | null
          before: Json | null
          board_id: string | null
          card_id: string | null
          created_at: string
          entity_id: string
          entity_type: string
          id: number
          tx_id: number
          undo_of_tx: number | null
          undone_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor: Database["public"]["Enums"]["actor"]
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          board_id?: string | null
          card_id?: string | null
          created_at?: string
          entity_id: string
          entity_type: string
          id?: never
          tx_id: number
          undo_of_tx?: number | null
          undone_at?: string | null
          user_id: string
        }
        Update: {
          action?: string
          actor?: Database["public"]["Enums"]["actor"]
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          board_id?: string | null
          card_id?: string | null
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: never
          tx_id?: number
          undo_of_tx?: number | null
          undone_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      board_columns: {
        Row: {
          board_id: string
          color: string | null
          created_at: string
          id: string
          name: string
          position: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          board_id: string
          color?: string | null
          created_at?: string
          id?: string
          name: string
          position?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          board_id?: string
          color?: string | null
          created_at?: string
          id?: string
          name?: string
          position?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_columns_board_id_user_id_fkey"
            columns: ["board_id", "user_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      board_invites: {
        Row: {
          board_id: string
          created_at: string
          email: string
          expires_at: string
          id: string
          owner_id: string
          role: string
        }
        ComputedFields: never
        Insert: {
          board_id: string
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          owner_id?: string
          role: string
        }
        Update: {
          board_id?: string
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          owner_id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_invites_board_id_owner_id_fkey"
            columns: ["board_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      board_members: {
        Row: {
          board_id: string
          created_at: string
          email: string
          owner_id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          board_id: string
          created_at?: string
          email: string
          owner_id: string
          role: string
          user_id: string
        }
        Update: {
          board_id?: string
          created_at?: string
          email?: string
          owner_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_members_board_id_owner_id_fkey"
            columns: ["board_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      boards: {
        Row: {
          archived_at: string | null
          color: string
          created_at: string
          icon: string
          id: string
          key: string
          name: string
          position: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          color?: string
          created_at?: string
          icon?: string
          id?: string
          key: string
          name: string
          position?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          color?: string
          created_at?: string
          icon?: string
          id?: string
          key?: string
          name?: string
          position?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      card_assignees: {
        Row: {
          assignee_id: string
          board_id: string
          card_id: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assignee_id: string
          board_id: string
          card_id: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Update: {
          assignee_id?: string
          board_id?: string
          card_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_assignees_card_id_board_id_fkey"
            columns: ["card_id", "board_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id", "board_id"]
          },
          {
            foreignKeyName: "card_assignees_card_id_user_id_fkey"
            columns: ["card_id", "user_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      card_attachments: {
        Row: {
          card_id: string
          created_at: string
          file_name: string | null
          height: number | null
          id: string
          kind: string
          path: string
          position: number
          size_bytes: number
          thumb_path: string | null
          user_id: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          file_name?: string | null
          height?: number | null
          id?: string
          kind?: string
          path: string
          position?: number
          size_bytes: number
          thumb_path?: string | null
          user_id?: string
          width?: number | null
        }
        Update: {
          card_id?: string
          created_at?: string
          file_name?: string | null
          height?: number | null
          id?: string
          kind?: string
          path?: string
          position?: number
          size_bytes?: number
          thumb_path?: string | null
          user_id?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "card_photos_card_id_user_id_fkey"
            columns: ["card_id", "user_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      card_comments: {
        Row: {
          actor: Database["public"]["Enums"]["actor"]
          author_id: string | null
          body: string
          card_id: string
          created_at: string
          edited_at: string | null
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor?: Database["public"]["Enums"]["actor"]
          author_id?: string | null
          body: string
          card_id: string
          created_at?: string
          edited_at?: string | null
          id?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          actor?: Database["public"]["Enums"]["actor"]
          author_id?: string | null
          body?: string
          card_id?: string
          created_at?: string
          edited_at?: string | null
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_comments_card_id_user_id_fkey"
            columns: ["card_id", "user_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      card_links: {
        Row: {
          card_id: string
          created_at: string
          id: string
          label: string | null
          position: number
          updated_at: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          id?: string
          label?: string | null
          position?: number
          updated_at?: string
          url: string
          user_id?: string
        }
        Update: {
          card_id?: string
          created_at?: string
          id?: string
          label?: string | null
          position?: number
          updated_at?: string
          url?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_links_card_id_user_id_fkey"
            columns: ["card_id", "user_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      card_tags: {
        Row: {
          board_id: string
          card_id: string
          created_at: string
          id: string
          tag_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          board_id: string
          card_id: string
          created_at?: string
          id?: string
          tag_id: string
          user_id?: string
        }
        Update: {
          board_id?: string
          card_id?: string
          created_at?: string
          id?: string
          tag_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_tags_card_id_board_id_fkey"
            columns: ["card_id", "board_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id", "board_id"]
          },
          {
            foreignKeyName: "card_tags_card_id_user_id_fkey"
            columns: ["card_id", "user_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "card_tags_tag_id_board_id_fkey"
            columns: ["tag_id", "board_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id", "board_id"]
          },
        ]
      }
      cards: {
        Row: {
          archived_at: string | null
          blocked_reason: string | null
          board_id: string | null
          column_id: string | null
          created_at: string
          description: string
          due_date: string | null
          estimate_minutes: number | null
          id: string
          number: number | null
          position: number
          priority: Database["public"]["Enums"]["priority"]
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          blocked_reason?: string | null
          board_id?: string | null
          column_id?: string | null
          created_at?: string
          description?: string
          due_date?: string | null
          estimate_minutes?: number | null
          id?: string
          number?: number | null
          position?: number
          priority?: Database["public"]["Enums"]["priority"]
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          blocked_reason?: string | null
          board_id?: string | null
          column_id?: string | null
          created_at?: string
          description?: string
          due_date?: string | null
          estimate_minutes?: number | null
          id?: string
          number?: number | null
          position?: number
          priority?: Database["public"]["Enums"]["priority"]
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cards_board_id_user_id_fkey"
            columns: ["board_id", "user_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "cards_column_id_board_id_fkey"
            columns: ["column_id", "board_id"]
            isOneToOne: false
            referencedRelation: "board_columns"
            referencedColumns: ["id", "board_id"]
          },
        ]
      }
      checklist_items: {
        Row: {
          card_id: string
          created_at: string
          done: boolean
          id: string
          position: number
          text: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          done?: boolean
          id?: string
          position?: number
          text: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          card_id?: string
          created_at?: string
          done?: boolean
          id?: string
          position?: number
          text?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_items_card_id_user_id_fkey"
            columns: ["card_id", "user_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      profiles: {
        Row: {
          accent_color: string
          avatar_path: string | null
          created_at: string
          display_name: string | null
          id: string
          theme_mode: Database["public"]["Enums"]["theme_mode"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accent_color?: string
          avatar_path?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          theme_mode?: Database["public"]["Enums"]["theme_mode"]
          updated_at?: string
        }
        Update: {
          accent_color?: string
          avatar_path?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          theme_mode?: Database["public"]["Enums"]["theme_mode"]
          updated_at?: string
        }
        Relationships: []
      }
      tags: {
        Row: {
          board_id: string
          color: string
          created_at: string
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          board_id: string
          color?: string
          created_at?: string
          id?: string
          name: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          board_id?: string
          color?: string
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tags_board_id_user_id_fkey"
            columns: ["board_id", "user_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      time_entries: {
        Row: {
          card_id: string
          created_at: string
          created_by: string | null
          ended_at: string | null
          id: string
          note: string | null
          source: string
          started_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          created_by?: string | null
          ended_at?: string | null
          id?: string
          note?: string | null
          source: string
          started_at?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          card_id?: string
          created_at?: string
          created_by?: string | null
          ended_at?: string | null
          id?: string
          note?: string | null
          source?: string
          started_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "time_entries_card_id_user_id_fkey"
            columns: ["card_id", "user_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_invitation: { Args: { p_invite_id: string }; Returns: string }
      activity_feed: {
        Args: {
          p_actor?: Database["public"]["Enums"]["actor"]
          p_before_id?: number
          p_card_id?: string
          p_limit?: number
          p_who?: string
        }
        Returns: {
          action: string
          actor: Database["public"]["Enums"]["actor"]
          actor_id: string
          after: Json
          before: Json
          board_name: string
          can_undo: boolean
          card_title: string
          changed_fields: string[]
          created_at: string
          entity_type: string
          from_board: string
          from_column: string
          is_undo: boolean
          last_id: number
          row_count: number
          tag_name: string
          to_board: string
          to_column: string
          tx_id: number
          undone: boolean
        }[]
      }
      activity_stats: {
        Args: { p_days?: number }
        Returns: {
          actor: Database["public"]["Enums"]["actor"]
          cards_changed: number
          cards_created: number
          cards_moved: number
          changes: number
          checklist_items_added: number
        }[]
      }
      create_board: {
        Args: { p_color: unknown; p_icon: string; p_name: string }
        Returns: {
          archived_at: string | null
          color: string
          created_at: string
          icon: string
          id: string
          key: string
          name: string
          position: number
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "boards"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      decline_invitation: { Args: { p_invite_id: string }; Returns: undefined }
      delete_column_moving_cards: {
        Args: { p_column_id: string; p_target_column_id: string }
        Returns: undefined
      }
      delete_all_archived: {
        Args: never
        Returns: {
          deleted_boards: number
          deleted_cards: number
        }[]
      }
      delete_permanently: {
        Args: { p_entity_type: string; p_id: string }
        Returns: undefined
      }
      duplicate_card: {
        Args: { p_card_id: string; p_title: string }
        Returns: string
      }
      move_card: {
        Args: {
          p_board_id: string
          p_card_id: string
          p_column_id: string
          p_position: number
        }
        Returns: {
          archived_at: string | null
          blocked_reason: string | null
          board_id: string | null
          column_id: string | null
          created_at: string
          description: string
          due_date: string | null
          estimate_minutes: number | null
          id: string
          number: number | null
          position: number
          priority: Database["public"]["Enums"]["priority"]
          title: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "cards"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      my_invitations: {
        Args: Record<PropertyKey, never>
        Returns: {
          board_color: string
          board_icon: string
          board_name: string
          expires_at: string
          id: string
          owner_name: string
          role: string
        }[]
      }
      renumber_cards: { Args: { p_column_id: string }; Returns: undefined }
      start_timer: { Args: { p_card_id: string }; Returns: string }
      storage_used: { Args: Record<PropertyKey, never>; Returns: number }
      stop_timer: { Args: Record<PropertyKey, never>; Returns: number }
      undo_operation: { Args: { p_tx_id: number }; Returns: undefined }
    }
    Enums: {
      actor: "user" | "claude"
      priority: "none" | "low" | "medium" | "high"
      theme_mode: "light" | "dark" | "system"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      actor: ["user", "claude"],
      priority: ["none", "low", "medium", "high"],
      theme_mode: ["light", "dark", "system"],
    },
  },
} as const
