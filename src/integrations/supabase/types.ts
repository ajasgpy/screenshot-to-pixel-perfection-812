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
  public: {
    Tables: {
      pricing_simulations: {
        Row: {
          channel_id: string
          channel_tax_rate: number
          commission_rate: number
          created_at: string
          desired_margin: number
          fixed_fee: number
          id: string
          logistics_cost: number
          other_expenses: number
          packaging_cost: number
          product_id: string
          reference_price: number
          tax_rules: NonNullable<Json>
          tenant_id: string
          units_per_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          channel_id: string
          channel_tax_rate?: number
          commission_rate?: number
          created_at?: string
          desired_margin?: number
          fixed_fee?: number
          id?: string
          logistics_cost?: number
          other_expenses?: number
          packaging_cost?: number
          product_id: string
          reference_price?: number
          tax_rules?: NonNullable<Json>
          tenant_id: string
          units_per_order?: number
          updated_at?: string
        }
        Update: {
          channel_id?: string
          channel_tax_rate?: number
          commission_rate?: number
          created_at?: string
          desired_margin?: number
          fixed_fee?: number
          id?: string
          logistics_cost?: number
          other_expenses?: number
          packaging_cost?: number
          product_id?: string
          reference_price?: number
          tax_rules?: NonNullable<Json>
          tenant_id?: string
          units_per_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pricing_simulations_tenant_channel_fkey"
            columns: ["tenant_id", "channel_id"]
            isOneToOne: false
            referencedRelation: "sales_channels"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "pricing_simulations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pricing_simulations_tenant_product_fkey"
            columns: ["tenant_id", "product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      product_tax_rules: {
        Row: {
          credit_rate: number
          id: string
          product_id: string
          rate: number
          tax: string
          tenant_id: string
          treatment: string
        }
        ComputedFields: never
        Insert: {
          credit_rate?: number
          id?: string
          product_id: string
          rate?: number
          tax: string
          tenant_id: string
          treatment?: string
        }
        Update: {
          credit_rate?: number
          id?: string
          product_id?: string
          rate?: number
          tax?: string
          tenant_id?: string
          treatment?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_tax_rules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_tax_rules_tenant_id_product_id_fkey"
            columns: ["tenant_id", "product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      products: {
        Row: {
          active: boolean
          additional_cost: number
          base_cost: number
          created_at: string
          ean: string
          icms_st_cost: number
          id: string
          inbound_freight: number
          ipi_cost: number
          name: string
          sku: string
          stock_quantity: number
          supplier_name: string
          tenant_id: string
          unit: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          additional_cost?: number
          base_cost?: number
          created_at?: string
          ean?: string
          icms_st_cost?: number
          id?: string
          inbound_freight?: number
          ipi_cost?: number
          name: string
          sku: string
          stock_quantity?: number
          supplier_name?: string
          tenant_id: string
          unit?: string
        }
        Update: {
          active?: boolean
          additional_cost?: number
          base_cost?: number
          created_at?: string
          ean?: string
          icms_st_cost?: number
          id?: string
          inbound_freight?: number
          ipi_cost?: number
          name?: string
          sku?: string
          stock_quantity?: number
          supplier_name?: string
          tenant_id?: string
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          id: string
          theme: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string
          id: string
          theme?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          theme?: string
        }
        Relationships: []
      }
      sales_channels: {
        Row: {
          active: boolean
          commission_rate: number
          created_at: string
          fixed_fee: number
          id: string
          kind: string
          logistics_cost: number
          name: string
          packaging_cost: number
          tax_rate: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          commission_rate?: number
          created_at?: string
          fixed_fee?: number
          id?: string
          kind?: string
          logistics_cost?: number
          name: string
          packaging_cost?: number
          tax_rate?: number
          tenant_id: string
        }
        Update: {
          active?: boolean
          commission_rate?: number
          created_at?: string
          fixed_fee?: number
          id?: string
          kind?: string
          logistics_cost?: number
          name?: string
          packaging_cost?: number
          tax_rate?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_channels_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_members: {
        Row: {
          created_at: string
          role: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          role?: string
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          role?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_members_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_tax_profiles: {
        Row: {
          credit_rate: number
          id: string
          rate: number
          tax: string
          tenant_id: string
          treatment: string
        }
        ComputedFields: never
        Insert: {
          credit_rate?: number
          id?: string
          rate?: number
          tax: string
          tenant_id: string
          treatment?: string
        }
        Update: {
          credit_rate?: number
          id?: string
          rate?: number
          tax?: string
          tenant_id?: string
          treatment?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_tax_profiles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_tenant: { Args: { tenant_name: string }; Returns: string }
      save_product: {
        Args: {
          p_data: Json
          p_product: string
          p_taxes: Json
          p_tenant: string
        }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
