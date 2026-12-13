export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
	graphql_public: {
		Tables: {
			[_ in never]: never;
		};
		Views: {
			[_ in never]: never;
		};
		Functions: {
			graphql: {
				Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
				Returns: Json;
			};
		};
		Enums: {
			[_ in never]: never;
		};
		CompositeTypes: {
			[_ in never]: never;
		};
	};
	public: {
		Tables: {
			audit_events: {
				Row: {
					action: string;
					actor_id: string | null;
					created_at: string;
					details: NonNullable<Json>;
					group_id: string;
					id: string;
					target_id: string | null;
				};
				ComputedFields: never;
				Insert: {
					action: string;
					actor_id?: string | null;
					created_at?: string;
					details?: NonNullable<Json>;
					group_id: string;
					id?: string;
					target_id?: string | null;
				};
				Update: {
					action?: string;
					actor_id?: string | null;
					created_at?: string;
					details?: NonNullable<Json>;
					group_id?: string;
					id?: string;
					target_id?: string | null;
				};
				Relationships: [
					{
						foreignKeyName: 'audit_events_actor_id_fkey';
						columns: ['actor_id'];
						isOneToOne: false;
						referencedRelation: 'participants';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'audit_events_group_id_fkey';
						columns: ['group_id'];
						isOneToOne: false;
						referencedRelation: 'groups';
						referencedColumns: ['id'];
					}
				];
			};
			bag_notes: {
				Row: {
					added_by: string | null;
					note: string;
					on_bag: boolean;
					supply_id: string;
				};
				ComputedFields: never;
				Insert: {
					added_by?: string | null;
					note: string;
					on_bag?: boolean;
					supply_id: string;
				};
				Update: {
					added_by?: string | null;
					note?: string;
					on_bag?: boolean;
					supply_id?: string;
				};
				Relationships: [
					{
						foreignKeyName: 'bag_notes_added_by_fkey';
						columns: ['added_by'];
						isOneToOne: false;
						referencedRelation: 'participants';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'bag_notes_supply_id_fkey';
						columns: ['supply_id'];
						isOneToOne: false;
						referencedRelation: 'supplies';
						referencedColumns: ['id'];
					}
				];
			};
			bean_notes: {
				Row: {
					note: string;
					participant_id: string;
					supply_id: string;
				};
				ComputedFields: never;
				Insert: {
					note: string;
					participant_id: string;
					supply_id: string;
				};
				Update: {
					note?: string;
					participant_id?: string;
					supply_id?: string;
				};
				Relationships: [
					{
						foreignKeyName: 'bean_notes_participant_id_fkey';
						columns: ['participant_id'];
						isOneToOne: false;
						referencedRelation: 'participants';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'bean_notes_supply_id_note_fkey';
						columns: ['supply_id', 'note'];
						isOneToOne: false;
						referencedRelation: 'bag_notes';
						referencedColumns: ['supply_id', 'note'];
					}
				];
			};
			bean_votes: {
				Row: {
					participant_id: string;
					rating: number;
					supply_id: string;
					updated_at: string;
				};
				ComputedFields: never;
				Insert: {
					participant_id: string;
					rating: number;
					supply_id: string;
					updated_at?: string;
				};
				Update: {
					participant_id?: string;
					rating?: number;
					supply_id?: string;
					updated_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: 'bean_votes_participant_id_fkey';
						columns: ['participant_id'];
						isOneToOne: false;
						referencedRelation: 'participants';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'bean_votes_supply_id_fkey';
						columns: ['supply_id'];
						isOneToOne: false;
						referencedRelation: 'supplies';
						referencedColumns: ['id'];
					}
				];
			};
			entries: {
				Row: {
					amount_cents: number;
					created_at: string;
					created_by: string;
					decided_at: string | null;
					decided_by: string | null;
					group_id: string;
					id: string;
					kind: string;
					method: string | null;
					note: string | null;
					paid_by: string;
					reversal_note: string | null;
					reversed_at: string | null;
					reversed_by: string | null;
					status: string;
				};
				ComputedFields: never;
				Insert: {
					amount_cents: number;
					created_at?: string;
					created_by: string;
					decided_at?: string | null;
					decided_by?: string | null;
					group_id: string;
					id?: string;
					kind: string;
					method?: string | null;
					note?: string | null;
					paid_by: string;
					reversal_note?: string | null;
					reversed_at?: string | null;
					reversed_by?: string | null;
					status?: string;
				};
				Update: {
					amount_cents?: number;
					created_at?: string;
					created_by?: string;
					decided_at?: string | null;
					decided_by?: string | null;
					group_id?: string;
					id?: string;
					kind?: string;
					method?: string | null;
					note?: string | null;
					paid_by?: string;
					reversal_note?: string | null;
					reversed_at?: string | null;
					reversed_by?: string | null;
					status?: string;
				};
				Relationships: [
					{
						foreignKeyName: 'entries_created_by_fkey';
						columns: ['created_by'];
						isOneToOne: false;
						referencedRelation: 'participants';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'entries_decided_by_fkey';
						columns: ['decided_by'];
						isOneToOne: false;
						referencedRelation: 'participants';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'entries_group_id_fkey';
						columns: ['group_id'];
						isOneToOne: false;
						referencedRelation: 'groups';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'entries_paid_by_fkey';
						columns: ['paid_by'];
						isOneToOne: false;
						referencedRelation: 'participants';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'entries_reversed_by_fkey';
						columns: ['reversed_by'];
						isOneToOne: false;
						referencedRelation: 'participants';
						referencedColumns: ['id'];
					}
				];
			};
			entry_shares: {
				Row: {
					entry_id: string;
					fixed_cents: number | null;
					participant_id: string;
					shares: number | null;
				};
				ComputedFields: never;
				Insert: {
					entry_id: string;
					fixed_cents?: number | null;
					participant_id: string;
					shares?: number | null;
				};
				Update: {
					entry_id?: string;
					fixed_cents?: number | null;
					participant_id?: string;
					shares?: number | null;
				};
				Relationships: [
					{
						foreignKeyName: 'entry_shares_entry_id_fkey';
						columns: ['entry_id'];
						isOneToOne: false;
						referencedRelation: 'entries';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'entry_shares_participant_id_fkey';
						columns: ['participant_id'];
						isOneToOne: false;
						referencedRelation: 'participants';
						referencedColumns: ['id'];
					}
				];
			};
			groups: {
				Row: {
					created_at: string;
					currency: string;
					deleted_at: string | null;
					grams_per_unit: number;
					has_pot: boolean;
					id: string;
					invite_code: string;
					ml_per_portion: number;
					name: string;
					paypal_handle: string | null;
					pot_instructions: string | null;
					pot_method: string;
					timezone: string;
					treasurer_id: string | null;
				};
				ComputedFields: never;
				Insert: {
					created_at?: string;
					currency?: string;
					deleted_at?: string | null;
					grams_per_unit?: number;
					has_pot?: boolean;
					id?: string;
					invite_code: string;
					ml_per_portion?: number;
					name: string;
					paypal_handle?: string | null;
					pot_instructions?: string | null;
					pot_method?: string;
					timezone?: string;
					treasurer_id?: string | null;
				};
				Update: {
					created_at?: string;
					currency?: string;
					deleted_at?: string | null;
					grams_per_unit?: number;
					has_pot?: boolean;
					id?: string;
					invite_code?: string;
					ml_per_portion?: number;
					name?: string;
					paypal_handle?: string | null;
					pot_instructions?: string | null;
					pot_method?: string;
					timezone?: string;
					treasurer_id?: string | null;
				};
				Relationships: [
					{
						foreignKeyName: 'groups_treasurer_fk';
						columns: ['treasurer_id'];
						isOneToOne: false;
						referencedRelation: 'participants';
						referencedColumns: ['id'];
					}
				];
			};
			logs: {
				Row: {
					group_id: string;
					id: string;
					kind: string;
					logged_at: string;
					participant_id: string;
					supply_id: string | null;
					units: number;
					voided_at: string | null;
				};
				ComputedFields: never;
				Insert: {
					group_id: string;
					id?: string;
					kind: string;
					logged_at?: string;
					participant_id: string;
					supply_id?: string | null;
					units: number;
					voided_at?: string | null;
				};
				Update: {
					group_id?: string;
					id?: string;
					kind?: string;
					logged_at?: string;
					participant_id?: string;
					supply_id?: string | null;
					units?: number;
					voided_at?: string | null;
				};
				Relationships: [
					{
						foreignKeyName: 'logs_group_id_fkey';
						columns: ['group_id'];
						isOneToOne: false;
						referencedRelation: 'groups';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'logs_participant_id_fkey';
						columns: ['participant_id'];
						isOneToOne: false;
						referencedRelation: 'participants';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'logs_supply_id_fkey';
						columns: ['supply_id'];
						isOneToOne: false;
						referencedRelation: 'supplies';
						referencedColumns: ['id'];
					}
				];
			};
			participants: {
				Row: {
					display_name: string;
					erased_at: string | null;
					group_id: string;
					id: string;
					joined_at: string;
					kind: string;
					left_at: string | null;
					paypal_handle: string | null;
					role: string;
					user_id: string | null;
				};
				ComputedFields: never;
				Insert: {
					display_name: string;
					erased_at?: string | null;
					group_id: string;
					id?: string;
					joined_at?: string;
					kind: string;
					left_at?: string | null;
					paypal_handle?: string | null;
					role?: string;
					user_id?: string | null;
				};
				Update: {
					display_name?: string;
					erased_at?: string | null;
					group_id?: string;
					id?: string;
					joined_at?: string;
					kind?: string;
					left_at?: string | null;
					paypal_handle?: string | null;
					role?: string;
					user_id?: string | null;
				};
				Relationships: [
					{
						foreignKeyName: 'participants_group_id_fkey';
						columns: ['group_id'];
						isOneToOne: false;
						referencedRelation: 'groups';
						referencedColumns: ['id'];
					}
				];
			};
			settings: {
				Row: {
					group_creation: string;
					group_creation_allowlist: string[];
					id: boolean;
				};
				ComputedFields: never;
				Insert: {
					group_creation?: string;
					group_creation_allowlist?: string[];
					id?: boolean;
				};
				Update: {
					group_creation?: string;
					group_creation_allowlist?: string[];
					id?: boolean;
				};
				Relationships: [];
			};
			supplies: {
				Row: {
					entry_id: string;
					finished_at: string | null;
					finished_by: string | null;
					group_id: string;
					id: string;
					in_grinder_at: string | null;
					kind: string;
					name: string;
					opened_at: string;
					origin: string | null;
					price_cents: number;
					roaster: string | null;
					size: number;
					voided_at: string | null;
					voided_by: string | null;
				};
				ComputedFields: never;
				Insert: {
					entry_id: string;
					finished_at?: string | null;
					finished_by?: string | null;
					group_id: string;
					id?: string;
					in_grinder_at?: string | null;
					kind: string;
					name: string;
					opened_at?: string;
					origin?: string | null;
					price_cents: number;
					roaster?: string | null;
					size: number;
					voided_at?: string | null;
					voided_by?: string | null;
				};
				Update: {
					entry_id?: string;
					finished_at?: string | null;
					finished_by?: string | null;
					group_id?: string;
					id?: string;
					in_grinder_at?: string | null;
					kind?: string;
					name?: string;
					opened_at?: string;
					origin?: string | null;
					price_cents?: number;
					roaster?: string | null;
					size?: number;
					voided_at?: string | null;
					voided_by?: string | null;
				};
				Relationships: [
					{
						foreignKeyName: 'supplies_entry_id_fkey';
						columns: ['entry_id'];
						isOneToOne: true;
						referencedRelation: 'entries';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'supplies_finished_by_fkey';
						columns: ['finished_by'];
						isOneToOne: false;
						referencedRelation: 'participants';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'supplies_group_id_fkey';
						columns: ['group_id'];
						isOneToOne: false;
						referencedRelation: 'groups';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'supplies_voided_by_fkey';
						columns: ['voided_by'];
						isOneToOne: false;
						referencedRelation: 'participants';
						referencedColumns: ['id'];
					}
				];
			};
		};
		Views: {
			[_ in never]: never;
		};
		Functions: {
			add_supply: {
				Args: {
					p_kind: string;
					p_name: string;
					p_notes?: string[];
					p_origin?: string;
					p_paid_from_pot?: boolean;
					p_price_cents: number;
					p_roaster?: string;
					p_size: number;
				};
				Returns: string;
			};
			cancel_pay_back: { Args: { p_entry: string }; Returns: undefined };
			cancel_payment: { Args: { p_entry: string }; Returns: undefined };
			cancel_top_up: { Args: { p_entry: string }; Returns: undefined };
			claim_ownership: { Args: Record<PropertyKey, never>; Returns: undefined };
			create_group: {
				Args: { p_currency?: string; p_display_name: string; p_name: string; p_pot?: boolean };
				Returns: string;
			};
			decide_payment: { Args: { p_entry: string; p_received_cents?: number }; Returns: undefined };
			decide_top_up: {
				Args: { p_confirm: boolean; p_entry: string; p_received_cents?: number };
				Returns: undefined;
			};
			delete_group: { Args: Record<PropertyKey, never>; Returns: undefined };
			delete_my_account: { Args: Record<PropertyKey, never>; Returns: undefined };
			finish_supply: { Args: { p_supply: string }; Returns: undefined };
			get_balances: {
				Args: Record<PropertyKey, never>;
				Returns: {
					active: boolean;
					balance_cents: number;
					consumed_cents: number;
					credit_cents: number;
					display_name: string;
					estimate_cents: number;
					kind: string;
					open_units: number;
					paid_cents: number;
					participant_id: string;
					settled_cents: number;
				}[];
			};
			get_invite_members: {
				Args: { p_invite_code: string };
				Returns: {
					display_name: string;
					participant_id: string;
					reclaimable: boolean;
				}[];
			};
			get_invite_preview: {
				Args: { p_invite_code: string };
				Returns: {
					current_bag: string;
					group_name: string;
					member_count: number;
					treasurer_name: string;
				}[];
			};
			get_league: {
				Args: { p_period?: string };
				Returns: {
					active: boolean;
					coffees: number;
					display_name: string;
					is_me: boolean;
					milk: number;
					participant_id: string;
					shots: number;
				}[];
			};
			get_league_awards: {
				Args: { p_period?: string };
				Returns: {
					award: string;
					display_name: string;
					participant_id: string;
					value: number;
				}[];
			};
			get_my_day: {
				Args: Record<PropertyKey, never>;
				Returns: {
					id: string;
					kind: string;
					logged_at: string;
					units: number;
				}[];
			};
			get_my_groups: {
				Args: Record<PropertyKey, never>;
				Returns: {
					display_name: string;
					group_id: string;
					invite_code: string;
					joined_at: string;
					name: string;
				}[];
			};
			get_pot_status: {
				Args: Record<PropertyKey, never>;
				Returns: {
					cash_cents: number;
					last_bag_price_cents: number;
					pending_cents: number;
					pending_count: number;
				}[];
			};
			get_supplies: {
				Args: Record<PropertyKey, never>;
				Returns: {
					avg_rating: number;
					can_edit_notes: boolean;
					can_reopen: boolean;
					expected_units: number;
					finished_at: string;
					from_pot: boolean;
					id: string;
					in_grinder_at: string;
					kind: string;
					my_logs: number;
					my_rating: number;
					my_units: number;
					name: string;
					notes: Json;
					opened_at: string;
					origin: string;
					paid_by_me: boolean;
					paid_by_name: string;
					price_cents: number;
					rating_count: number;
					roaster: string;
					size: number;
					unit_cents: number;
					units_logged: number;
				}[];
			};
			get_trophies: {
				Args: Record<PropertyKey, never>;
				Returns: {
					active: boolean;
					award: string;
					display_name: string;
					is_me: boolean;
					months: string[];
					participant_id: string;
					wins: number;
				}[];
			};
			join_group: { Args: { p_display_name: string; p_invite_code: string }; Returns: string };
			leave_group: { Args: Record<PropertyKey, never>; Returns: undefined };
			log_coffee: { Args: { p_bag?: string; p_units: number }; Returns: string };
			log_milk: { Args: { p_supply?: string }; Returns: string };
			mark_seen: { Args: Record<PropertyKey, never>; Returns: undefined };
			my_group_id: { Args: Record<PropertyKey, never>; Returns: string };
			ownership_claim: { Args: Record<PropertyKey, never>; Returns: number };
			pay_back_member: {
				Args: { p_amount_cents: number; p_note?: string; p_participant: string };
				Returns: string;
			};
			ping: { Args: Record<PropertyKey, never>; Returns: boolean };
			rate_bean_bag: { Args: { p_bag: string; p_rating?: number }; Returns: undefined };
			reclaim_member: { Args: { p_invite_code: string; p_participant: string }; Returns: string };
			record_payment: {
				Args: { p_amount_cents: number; p_note?: string; p_to: string };
				Returns: string;
			};
			refresh_invite_code: { Args: Record<PropertyKey, never>; Returns: string };
			remove_bean_note: { Args: { p_bag: string; p_note: string }; Returns: undefined };
			remove_member: { Args: { p_participant: string }; Returns: undefined };
			rename_group: { Args: { p_name: string }; Returns: undefined };
			reopen_supply: { Args: { p_supply: string }; Returns: undefined };
			request_top_up: { Args: { p_amount_cents: number; p_note?: string }; Returns: string };
			restore_group: { Args: Record<PropertyKey, never>; Returns: string };
			restore_member: { Args: { p_participant: string }; Returns: undefined };
			retire_pot: { Args: Record<PropertyKey, never>; Returns: undefined };
			reverse_entry: { Args: { p_entry: string; p_note?: string }; Returns: undefined };
			set_currency: { Args: { p_currency: string }; Returns: undefined };
			set_display_name: { Args: { p_display_name: string }; Returns: undefined };
			set_in_grinder: { Args: { p_bag: string; p_in?: boolean }; Returns: undefined };
			set_my_paypal: { Args: { p_handle: string }; Returns: undefined };
			set_treasurer: { Args: { p_participant: string }; Returns: undefined };
			start_pot: { Args: Record<PropertyKey, never>; Returns: undefined };
			toggle_bean_note: { Args: { p_bag: string; p_note: string }; Returns: boolean };
			transfer_ownership: { Args: { p_participant: string }; Returns: undefined };
			undo_last_log: { Args: Record<PropertyKey, never>; Returns: string };
			update_pot_settings: {
				Args: { p_instructions: string; p_method: string; p_paypal_handle: string };
				Returns: undefined;
			};
			void_supply: { Args: { p_supply: string }; Returns: undefined };
		};
		Enums: {
			[_ in never]: never;
		};
		CompositeTypes: {
			[_ in never]: never;
		};
	};
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
	DefaultSchemaTableNameOrOptions extends
		| keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
		| { schema: keyof DatabaseWithoutInternals },
	TableName extends (DefaultSchemaTableNameOrOptions extends {
		schema: keyof DatabaseWithoutInternals;
	}
		? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
				DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
		: never) = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
	? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
			DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
			Row: infer R;
		}
		? R
		: never
	: DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
		? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
				Row: infer R;
			}
			? R
			: never
		: never;

export type TablesInsert<
	DefaultSchemaTableNameOrOptions extends
		keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
	TableName extends (DefaultSchemaTableNameOrOptions extends {
		schema: keyof DatabaseWithoutInternals;
	}
		? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
		: never) = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
	? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
			Insert: infer I;
		}
		? I
		: never
	: DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
		? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
				Insert: infer I;
			}
			? I
			: never
		: never;

export type TablesUpdate<
	DefaultSchemaTableNameOrOptions extends
		keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
	TableName extends (DefaultSchemaTableNameOrOptions extends {
		schema: keyof DatabaseWithoutInternals;
	}
		? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
		: never) = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
	? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
			Update: infer U;
		}
		? U
		: never
	: DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
		? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
				Update: infer U;
			}
			? U
			: never
		: never;

export type Enums<
	DefaultSchemaEnumNameOrOptions extends
		keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
	EnumName extends (DefaultSchemaEnumNameOrOptions extends {
		schema: keyof DatabaseWithoutInternals;
	}
		? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
		: never) = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
	? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
	: DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
		? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
		: never;

export type CompositeTypes<
	PublicCompositeTypeNameOrOptions extends
		keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
	CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
		schema: keyof DatabaseWithoutInternals;
	}
		? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
		: never) = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
	? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
	: PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
		? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
		: never;

export const Constants = {
	graphql_public: {
		Enums: {}
	},
	public: {
		Enums: {}
	}
} as const;
