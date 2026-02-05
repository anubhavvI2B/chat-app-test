/**
 * Database Initializer Service
 *
 * Basic Flow:
 * 1. App launches → Check if database has data
 * 2. No data → Seed from seed.ts (first launch)
 * 3. Has data → Skip seeding (subsequent launches)
 * 4. All reads come from local database
 *
 * WatermelonDB Notes:
 * - Schema is auto-created on first database access
 * - "Initialized" = conversations table has data
 * - All writes use Writers and batching (enforced in seed.ts)
 */

import database from './index';
import Conversation from './models/Conversation';
import {seedDatabase, SeedResult} from './seed';

/**
 * Initialization states
 */
export enum InitializationState {
  CHECKING = 'CHECKING',
  SEEDING = 'SEEDING',
  COMPLETE = 'COMPLETE',
  ERROR = 'ERROR',
}

/**
 * Result of initialization
 */
export interface InitializationResult {
  success: boolean;
  wasFirstLaunch: boolean;
  error?: Error;
  seedResult?: SeedResult;
}

/**
 * Progress callback for UI updates
 */
export type InitializationProgressCallback = (
  state: InitializationState,
  message: string,
) => void;

/**
 * DatabaseInitializer - Singleton
 *
 * Ensures initialization runs only once, even if called from multiple places.
 */
class DatabaseInitializer {
  private static instance: DatabaseInitializer;
  private initPromise: Promise<InitializationResult> | null = null;

  private constructor() {}

  static getInstance(): DatabaseInitializer {
    if (!DatabaseInitializer.instance) {
      DatabaseInitializer.instance = new DatabaseInitializer();
    }
    return DatabaseInitializer.instance;
  }

  /**
   * Check if database has been seeded
   */
  async isDatabaseInitialized(): Promise<boolean> {
    try {
      const count = await database
        .get<Conversation>('conversations')
        .query()
        .fetchCount();
      return count > 0;
    } catch (error) {
      console.error('[DatabaseInitializer] Error checking database:', error);
      return false;
    }
  }

  /**
   * Initialize database - safe to call multiple times
   */
  async initialize(
    onProgress?: InitializationProgressCallback,
  ): Promise<InitializationResult> {
    // Return existing promise if already running
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = this.runInitialization(onProgress);
    return this.initPromise;
  }

  private async runInitialization(
    onProgress?: InitializationProgressCallback,
  ): Promise<InitializationResult> {
    try {
      // Step 1: Check if already initialized
      onProgress?.(InitializationState.CHECKING, 'Checking database...');
      const isInitialized = await this.isDatabaseInitialized();

      if (isInitialized) {
        // Already has data - skip seeding
        onProgress?.(InitializationState.COMPLETE, 'Ready');
        return {success: true, wasFirstLaunch: false};
      }

      // Step 2: First launch - seed database
      onProgress?.(InitializationState.SEEDING, 'Loading initial data...');
      const seedResult = await seedDatabase((message: string) => {
        onProgress?.(InitializationState.SEEDING, message);
      });

      // Step 3: Done
      onProgress?.(InitializationState.COMPLETE, 'Ready');
      return {success: true, wasFirstLaunch: true, seedResult};

    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      console.error('[DatabaseInitializer] Failed:', err);
      onProgress?.(InitializationState.ERROR, err.message);
      return {success: false, wasFirstLaunch: false, error: err};
    }
  }

  /**
   * Reset state - allows re-initialization after clearDatabase()
   */
  reset(): void {
    this.initPromise = null;
  }
}

// Singleton instance
export const databaseInitializer = DatabaseInitializer.getInstance();

// Convenience function
export async function initializeDatabase(
  onProgress?: InitializationProgressCallback,
): Promise<InitializationResult> {
  return databaseInitializer.initialize(onProgress);
}
