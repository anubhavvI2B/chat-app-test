/**
 * Chat Application Entry Point
 *
 * App Startup Flow:
 * 1. Check if local database has been initialized (WatermelonDB/SQLite)
 * 2. If not initialized: seed database with initial data from seed.ts
 * 3. If already initialized: skip seeding, proceed to app
 *
 * The initialization logic is handled by DatabaseInitializer service,
 * which is designed to support future server-based syncing without
 * requiring refactoring of the core initialization logic.
 *
 * @format
 */

import React, {useState, useEffect, useCallback} from 'react';
import {
  StatusBar,
  StyleSheet,
  View,
  Text,
  ActivityIndicator,
  Modal,
  TouchableOpacity,
  Alert,
} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';

import HomePage, {ConversationType} from './src/database/screen/HomePage';
import ChatScreenP2P from './src/database/screen/ChatScreenP2P';
import ChatScreenGroup from './src/database/screen/ChatScreenGroup';
import {clearDatabase} from './src/database/seed';
import {
  initializeDatabase,
  InitializationState,
  databaseInitializer,
} from './src/database/initializer';
import {SeedResult} from './src/database/seed';

// SQLite comparison imports
import BenchmarkScreen from './src/BenchmarkScreen';
import {ChatScreenSQLite, initDatabase as initSQLiteDatabase} from './src/sqlite';

// OP-SQLite + Zustand imports
import {ChatScreenOPSQLite, initOPSQLiteDatabase} from './src/opsqlite';

// Benchmark test conversation ID
const BENCHMARK_CONVERSATION_ID = 'benchmark-test-conversation';

type Screen =
  | {type: 'home'}
  | {type: 'p2p'; conversationId: string; title: string}
  | {type: 'group'; conversationId: string; title: string; participantCount: number}
  | {type: 'benchmark'}
  | {type: 'sqlite-chat'}
  | {type: 'opsqlite-chat'}
  | {type: 'watermelon-benchmark-chat'};

function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" backgroundColor="#1F2C34" />
      <AppContent />
    </SafeAreaProvider>
  );
}

function AppContent() {
  const [currentScreen, setCurrentScreen] = useState<Screen>({type: 'home'});
  const [isLoading, setIsLoading] = useState(true);
  const [loadingMessage, setLoadingMessage] = useState('Starting app...');
  const [initError, setInitError] = useState<string | null>(null);
  const [showSeedModal, setShowSeedModal] = useState(false);
  const [seedResult, setSeedResult] = useState<SeedResult | null>(null);

  useEffect(() => {
    const runInitialization = async () => {
      try {
        const result = await initializeDatabase(
          (state: InitializationState, message: string) => {
            setLoadingMessage(message);
          },
        );

        if (result.success) {
          setIsLoading(false);
          if (result.wasFirstLaunch && result.seedResult) {
            console.log('[App] First launch - database seeded successfully');
            setSeedResult(result.seedResult);
            setShowSeedModal(true);
          } else {
            console.log('[App] Database already initialized - skipped seeding');
          }
        } else {
          setInitError(result.error?.message || 'Unknown initialization error');
        }
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : 'Unknown error';
        console.error('[App] Failed to initialize database:', errorMessage);
        setInitError(errorMessage);
      }
    };

    runInitialization();
  }, []);

  const handleSelectConversation = (
    conversationId: string,
    title: string,
    conversationType: ConversationType,
    participantCount: number,
  ) => {
    if (conversationType === 'group') {
      setCurrentScreen({type: 'group', conversationId, title, participantCount});
    } else {
      setCurrentScreen({type: 'p2p', conversationId, title});
    }
  };

  const handleBack = () => {
    setCurrentScreen({type: 'home'});
  };

  const handleOpenBenchmark = useCallback(async () => {
    // Initialize SQLite databases before opening benchmark
    console.log('[App] Opening benchmark screen...');
    try {
      console.log('[App] Initializing SQLite databases...');
      await initSQLiteDatabase();
      console.log('[App] Quick SQLite initialized successfully');
      initOPSQLiteDatabase();
      console.log('[App] OP-SQLite initialized successfully');
      setCurrentScreen({type: 'benchmark'});
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('[App] Failed to initialize SQLite:', errorMessage);
      Alert.alert(
        'SQLite Error',
        `Failed to initialize SQLite database: ${errorMessage}`,
        [{text: 'OK'}],
      );
    }
  }, []);

  const handleBackFromBenchmark = () => {
    setCurrentScreen({type: 'home'});
  };

  /**
   * Reset database handler
   *
   * Clears all data and re-seeds from scratch.
   * Properly resets the initializer state to allow re-seeding.
   */
  const handleResetDatabase = useCallback(async () => {
    setIsLoading(true);
    setInitError(null);
    setLoadingMessage('Clearing database...');

    try {
      // Clear all database data
      await clearDatabase();

      // Reset initializer so it can run again
      databaseInitializer.reset();

      // Re-run initialization (will seed since database is now empty)
      const result = await initializeDatabase(
        (state: InitializationState, message: string) => {
          setLoadingMessage(message);
        },
      );

      if (result.success) {
        setCurrentScreen({type: 'home'});
        setIsLoading(false);
        if (result.seedResult) {
          setSeedResult(result.seedResult);
          setShowSeedModal(true);
        }
      } else {
        setInitError(result.error?.message || 'Failed to reset database');
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      console.error('[App] Failed to reset database:', errorMessage);
      setInitError(errorMessage);
    }
  }, []);

  // Show loading or error state
  if (isLoading || initError) {
    return (
      <View style={styles.loadingContainer}>
        {initError ? (
          <>
            <Text style={styles.errorIcon}>⚠️</Text>
            <Text style={styles.errorText}>Initialization Error</Text>
            <Text style={styles.loadingText}>{initError}</Text>
          </>
        ) : (
          <>
            <ActivityIndicator size="large" color="#25D366" />
            <Text style={styles.loadingText}>{loadingMessage}</Text>
          </>
        )}
      </View>
    );
  }

  const renderScreen = () => {
    switch (currentScreen.type) {
      case 'home':
        return (
          <HomePage
            onSelectConversation={handleSelectConversation}
            onResetDatabase={handleResetDatabase}
            onOpenBenchmark={handleOpenBenchmark}
          />
        );
      case 'p2p':
        return (
          <ChatScreenP2P
            conversationId={currentScreen.conversationId}
            title={currentScreen.title}
            onBack={handleBack}
          />
        );
      case 'group':
        return (
          <ChatScreenGroup
            conversationId={currentScreen.conversationId}
            title={currentScreen.title}
            participantCount={currentScreen.participantCount}
            onBack={handleBack}
          />
        );
      case 'benchmark':
        return (
          <BenchmarkScreen
            onOpenWatermelonChat={() => setCurrentScreen({type: 'watermelon-benchmark-chat'})}
            onOpenSQLiteChat={() => setCurrentScreen({type: 'sqlite-chat'})}
            onOpenOPSQLiteChat={() => setCurrentScreen({type: 'opsqlite-chat'})}
            onBack={handleBackFromBenchmark}
          />
        );
      case 'sqlite-chat':
        return (
          <ChatScreenSQLite
            conversationId={BENCHMARK_CONVERSATION_ID}
            title="Quick SQLite Benchmark"
            onBack={() => setCurrentScreen({type: 'benchmark'})}
          />
        );
      case 'opsqlite-chat':
        return (
          <ChatScreenOPSQLite
            conversationId={BENCHMARK_CONVERSATION_ID}
            title="OP-SQLite + Zustand"
            onBack={() => setCurrentScreen({type: 'benchmark'})}
          />
        );
      case 'watermelon-benchmark-chat':
        return (
          <ChatScreenP2P
            conversationId={BENCHMARK_CONVERSATION_ID}
            title="WatermelonDB Benchmark"
            onBack={() => setCurrentScreen({type: 'benchmark'})}
          />
        );
    }
  };

  const formatTime = (ms: number): string => {
    if (ms < 1000) {
      return `${ms}ms`;
    }
    return `${(ms / 1000).toFixed(2)}s`;
  };

  return (
    <View style={styles.container}>
      {renderScreen()}

      {/* Seed Result Modal */}
      <Modal
        visible={showSeedModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSeedModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Database Seeded</Text>

            {seedResult && (
              <View style={styles.statsContainer}>
                <View style={styles.statRow}>
                  <Text style={styles.statLabel}>Time taken:</Text>
                  <Text style={styles.statValue}>
                    {formatTime(seedResult.totalTimeMs)}
                  </Text>
                </View>
                <View style={styles.statRow}>
                  <Text style={styles.statLabel}>Conversations:</Text>
                  <Text style={styles.statValue}>
                    {seedResult.conversationCount}
                  </Text>
                </View>
                <View style={styles.statRow}>
                  <Text style={styles.statLabel}>Messages:</Text>
                  <Text style={styles.statValue}>
                    {seedResult.messageCount.toLocaleString()}
                  </Text>
                </View>
                <View style={styles.statRow}>
                  <Text style={styles.statLabel}>Speed:</Text>
                  <Text style={styles.statValue}>
                    {Math.round(
                      seedResult.messageCount / (seedResult.totalTimeMs / 1000),
                    ).toLocaleString()}{' '}
                    msgs/sec
                  </Text>
                </View>
              </View>
            )}

            <TouchableOpacity
              style={styles.modalButton}
              onPress={() => setShowSeedModal(false)}>
              <Text style={styles.modalButtonText}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#0B141A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#8696A0',
    fontSize: 14,
    marginTop: 16,
    textAlign: 'center',
    paddingHorizontal: 32,
  },
  errorIcon: {
    fontSize: 48,
    marginBottom: 16,
  },
  errorText: {
    color: '#FF6B6B',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#1F2C34',
    borderRadius: 16,
    padding: 24,
    width: '80%',
    maxWidth: 320,
  },
  modalTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 20,
  },
  statsContainer: {
    marginBottom: 20,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#2A3942',
  },
  statLabel: {
    color: '#8696A0',
    fontSize: 14,
  },
  statValue: {
    color: '#25D366',
    fontSize: 14,
    fontWeight: '600',
  },
  modalButton: {
    backgroundColor: '#25D366',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  modalButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default App;
