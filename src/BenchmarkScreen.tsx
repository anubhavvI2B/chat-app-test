/**
 * Benchmark Comparison Screen
 * Compares WatermelonDB vs Raw SQLite vs OP-SQLite + Zustand performance
 */

import React, {useState, useCallback} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';

// SQLite imports (react-native-quick-sqlite)
import {
  initDatabase as initSQLite,
  resetAndSeedSQLite,
  getMessages as getSQLiteMessages,
  insertMessage as insertSQLiteMessage,
  clearMessages as clearSQLiteMessages,
} from './sqlite';

// OP-SQLite + Zustand imports
import {
  initOPSQLiteDatabase,
  resetAndSeedOPSQLite,
  getOPSQLiteMessages,
  insertOPSQLiteMessage,
  clearOPSQLiteMessages,
} from './opsqlite';

// WatermelonDB imports
import database from './database';
import {Q} from '@nozbe/watermelondb';
import Message from './database/models/Message';

// Test conversation ID
const TEST_CONVERSATION_ID = 'benchmark-test-conversation';

interface BenchmarkResult {
  name: string;
  watermelonDB: number | null;
  sqlite: number | null;
  opSqlite: number | null;
  winner: 'watermelondb' | 'sqlite' | 'opsqlite' | 'tie' | null;
}

interface BenchmarkScreenProps {
  onOpenWatermelonChat: () => void;
  onOpenSQLiteChat: () => void;
  onOpenOPSQLiteChat: () => void;
  onBack: () => void;
}

const BenchmarkScreen = ({
  onOpenWatermelonChat,
  onOpenSQLiteChat,
  onOpenOPSQLiteChat,
  onBack,
}: BenchmarkScreenProps) => {
  const [isRunning, setIsRunning] = useState(false);
  const [currentTest, setCurrentTest] = useState<string | null>(null);
  const [results, setResults] = useState<BenchmarkResult[]>([]);
  const [messageCount, setMessageCount] = useState(1000);

  // Helper to determine winner among three
  const getWinner = (wm: number, sql: number, op: number): 'watermelondb' | 'sqlite' | 'opsqlite' | 'tie' => {
    const min = Math.min(wm, sql, op);
    if (wm === min && sql === min && op === min) return 'tie';
    if (wm === min) return 'watermelondb';
    if (sql === min) return 'sqlite';
    return 'opsqlite';
  };

  // Seed databases with test data
  const seedDatabases = useCallback(async () => {
    setIsRunning(true);
    setCurrentTest('Seeding databases...');
    setResults([]);

    try {
      // Seed SQLite (react-native-quick-sqlite)
      setCurrentTest('Seeding SQLite (quick-sqlite)...');
      initSQLite();
      const sqliteResult = resetAndSeedSQLite({
        conversationId: TEST_CONVERSATION_ID,
        messageCount,
        title: 'Benchmark Chat',
      });

      // Seed OP-SQLite
      setCurrentTest('Seeding OP-SQLite...');
      initOPSQLiteDatabase();
      const opSqliteResult = resetAndSeedOPSQLite({
        conversationId: TEST_CONVERSATION_ID,
        messageCount,
        title: 'Benchmark Chat',
      });

      // Seed WatermelonDB
      setCurrentTest('Seeding WatermelonDB...');
      const wmStartTime = performance.now();

      // Clear existing messages using batch
      const existing = await database
        .get<Message>('messages')
        .query(Q.where('conversation_id', TEST_CONVERSATION_ID))
        .fetch();

      if (existing.length > 0) {
        await database.write(async () => {
          const deletions = existing.map(msg => msg.prepareDestroyPermanently());
          await database.batch(...deletions);
        });
      }

      // Create new messages using batch (much faster than individual creates)
      const messagesCollection = database.get<Message>('messages');

      await database.write(async () => {
        const batch = [];
        for (let i = 0; i < messageCount; i++) {
          batch.push(
            messagesCollection.prepareCreate(msg => {
              msg.content = `Test message #${i + 1} [WatermelonDB]`;
              msg.senderId = `user${(i % 5) + 1}`;
              msg.conversationId = TEST_CONVERSATION_ID;
              msg.isSent = true;
            }),
          );
        }
        await database.batch(...batch);
      });

      const wmTotalTime = performance.now() - wmStartTime;

      setResults([
        {
          name: `Bulk Insert (${messageCount} messages)`,
          watermelonDB: wmTotalTime,
          sqlite: sqliteResult.totalTime,
          opSqlite: opSqliteResult.totalTime,
          winner: getWinner(wmTotalTime, sqliteResult.totalTime, opSqliteResult.totalTime),
        },
      ]);

      Alert.alert('Seed Complete', `Seeded ${messageCount} messages in all three databases`);
    } catch (error) {
      console.error('Seed error:', error);
      Alert.alert('Error', `Failed to seed databases: ${error}`);
    } finally {
      setIsRunning(false);
      setCurrentTest(null);
    }
  }, [messageCount]);

  // Run query benchmarks
  const runQueryBenchmarks = useCallback(async () => {
    setIsRunning(true);
    const newResults: BenchmarkResult[] = [];

    try {
      // Initialize databases
      initSQLite();
      initOPSQLiteDatabase();

      // Test 1: Initial query (30 messages)
      setCurrentTest('Testing initial query (30 messages)...');

      // SQLite (react-native-quick-sqlite)
      const {queryTime: sqliteInitial} = getSQLiteMessages(TEST_CONVERSATION_ID, 30);

      // OP-SQLite
      const {queryTime: opSqliteInitial} = getOPSQLiteMessages(TEST_CONVERSATION_ID, 30);

      // WatermelonDB
      const wmInitialStart = performance.now();
      await database
        .get<Message>('messages')
        .query(
          Q.where('conversation_id', TEST_CONVERSATION_ID),
          Q.sortBy('created_at', Q.desc),
          Q.take(30),
        )
        .fetch();
      const wmInitialTime = performance.now() - wmInitialStart;

      newResults.push({
        name: 'Initial Query (30 msgs)',
        watermelonDB: wmInitialTime,
        sqlite: sqliteInitial,
        opSqlite: opSqliteInitial,
        winner: getWinner(wmInitialTime, sqliteInitial, opSqliteInitial),
      });

      // Test 2: Pagination query
      setCurrentTest('Testing pagination query...');

      const oldTimestamp = Date.now() - 15 * 24 * 60 * 60 * 1000; // 15 days ago

      // SQLite (react-native-quick-sqlite)
      const {queryTime: sqlitePagination} = getSQLiteMessages(
        TEST_CONVERSATION_ID,
        30,
        oldTimestamp,
      );

      // OP-SQLite
      const {queryTime: opSqlitePagination} = getOPSQLiteMessages(
        TEST_CONVERSATION_ID,
        30,
        oldTimestamp,
      );

      // WatermelonDB
      const wmPaginationStart = performance.now();
      await database
        .get<Message>('messages')
        .query(
          Q.where('conversation_id', TEST_CONVERSATION_ID),
          Q.where('created_at', Q.lt(oldTimestamp)),
          Q.sortBy('created_at', Q.desc),
          Q.take(30),
        )
        .fetch();
      const wmPaginationTime = performance.now() - wmPaginationStart;

      newResults.push({
        name: 'Pagination Query (30 msgs)',
        watermelonDB: wmPaginationTime,
        sqlite: sqlitePagination,
        opSqlite: opSqlitePagination,
        winner: getWinner(wmPaginationTime, sqlitePagination, opSqlitePagination),
      });

      // Test 3: Count query
      setCurrentTest('Testing count query...');

      // SQLite
      const sqliteCountStart = performance.now();
      getSQLiteMessages(TEST_CONVERSATION_ID, 1);
      const sqliteCountTime = performance.now() - sqliteCountStart;

      // OP-SQLite
      const opSqliteCountStart = performance.now();
      getOPSQLiteMessages(TEST_CONVERSATION_ID, 1);
      const opSqliteCountTime = performance.now() - opSqliteCountStart;

      // WatermelonDB
      const wmCountStart = performance.now();
      await database
        .get<Message>('messages')
        .query(Q.where('conversation_id', TEST_CONVERSATION_ID))
        .fetchCount();
      const wmCountTime = performance.now() - wmCountStart;

      newResults.push({
        name: 'Count Query',
        watermelonDB: wmCountTime,
        sqlite: sqliteCountTime,
        opSqlite: opSqliteCountTime,
        winner: getWinner(wmCountTime, sqliteCountTime, opSqliteCountTime),
      });

      // Test 4: Single insert
      setCurrentTest('Testing single insert...');

      // SQLite (react-native-quick-sqlite)
      const {insertTime: sqliteInsert} = insertSQLiteMessage(
        TEST_CONVERSATION_ID,
        'Benchmark test message',
        'user1',
      );

      // OP-SQLite
      const {insertTime: opSqliteInsert} = insertOPSQLiteMessage(
        TEST_CONVERSATION_ID,
        'Benchmark test message',
        'user1',
      );

      // WatermelonDB
      const wmInsertStart = performance.now();
      await database.write(async () => {
        await database.get<Message>('messages').create(msg => {
          msg.content = 'Benchmark test message';
          msg.senderId = 'user1';
          msg.conversationId = TEST_CONVERSATION_ID;
          msg.isSent = true;
        });
      });
      const wmInsertTime = performance.now() - wmInsertStart;

      newResults.push({
        name: 'Single Insert',
        watermelonDB: wmInsertTime,
        sqlite: sqliteInsert,
        opSqlite: opSqliteInsert,
        winner: getWinner(wmInsertTime, sqliteInsert, opSqliteInsert),
      });

      setResults(newResults);
    } catch (error) {
      console.error('Benchmark error:', error);
      Alert.alert('Error', `Failed to run benchmarks: ${error}`);
    } finally {
      setIsRunning(false);
      setCurrentTest(null);
    }
  }, []);

  const countWins = () => {
    let wmWins = 0;
    let sqliteWins = 0;
    let opSqliteWins = 0;
    results.forEach(r => {
      if (r.winner === 'watermelondb') wmWins++;
      if (r.winner === 'sqlite') sqliteWins++;
      if (r.winner === 'opsqlite') opSqliteWins++;
    });
    return {wmWins, sqliteWins, opSqliteWins};
  };

  const {wmWins, sqliteWins, opSqliteWins} = countWins();

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={onBack}>
          <Text style={styles.backButtonText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Database Benchmark</Text>
      </View>

      <ScrollView style={styles.content}>
        {/* Legend */}
        <View style={styles.legendContainer}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, {backgroundColor: '#25D366'}]} />
            <Text style={styles.legendText}>WatermelonDB</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, {backgroundColor: '#FF6B6B'}]} />
            <Text style={styles.legendText}>Quick SQLite</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, {backgroundColor: '#9B59B6'}]} />
            <Text style={styles.legendText}>OP-SQLite</Text>
          </View>
        </View>

        {/* Message Count Selector */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Test Data Size</Text>
          <View style={styles.countSelector}>
            {[100, 500, 1000, 5000, 10000].map(count => (
              <TouchableOpacity
                key={count}
                style={[
                  styles.countButton,
                  messageCount === count && styles.countButtonActive,
                ]}
                onPress={() => setMessageCount(count)}>
                <Text
                  style={[
                    styles.countButtonText,
                    messageCount === count && styles.countButtonTextActive,
                  ]}>
                  {count >= 1000 ? `${count / 1000}k` : count}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Actions</Text>
          <TouchableOpacity
            style={[styles.actionButton, styles.seedButton]}
            onPress={seedDatabases}
            disabled={isRunning}>
            <Text style={styles.actionButtonText}>
              {isRunning && currentTest?.includes('Seed')
                ? 'Seeding...'
                : `Seed ${messageCount} Messages`}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.benchmarkButton]}
            onPress={runQueryBenchmarks}
            disabled={isRunning}>
            <Text style={styles.actionButtonText}>
              {isRunning && !currentTest?.includes('Seed')
                ? 'Running...'
                : 'Run Query Benchmarks'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Current Test */}
        {currentTest && (
          <View style={styles.currentTestContainer}>
            <ActivityIndicator size="small" color="#FFFFFF" />
            <Text style={styles.currentTestText}>{currentTest}</Text>
          </View>
        )}

        {/* Results */}
        {results.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Results</Text>

            {/* Score */}
            <View style={styles.scoreContainer}>
              <View style={styles.scoreItem}>
                <Text style={[styles.scoreValue, {color: '#25D366'}]}>{wmWins}</Text>
                <Text style={styles.scoreLabel}>WatermelonDB</Text>
              </View>
              <Text style={styles.scoreVs}>vs</Text>
              <View style={styles.scoreItem}>
                <Text style={[styles.scoreValue, {color: '#FF6B6B'}]}>{sqliteWins}</Text>
                <Text style={styles.scoreLabel}>Quick SQLite</Text>
              </View>
              <Text style={styles.scoreVs}>vs</Text>
              <View style={styles.scoreItem}>
                <Text style={[styles.scoreValue, {color: '#9B59B6'}]}>{opSqliteWins}</Text>
                <Text style={styles.scoreLabel}>OP-SQLite</Text>
              </View>
            </View>

            {/* Result Cards */}
            {results.map((result, index) => (
              <View key={index} style={styles.resultCard}>
                <Text style={styles.resultName}>{result.name}</Text>
                <View style={styles.resultRow}>
                  <View style={styles.resultItem}>
                    <Text style={[styles.resultLabel, {color: '#25D366'}]}>WatermelonDB</Text>
                    <Text
                      style={[
                        styles.resultValue,
                        result.winner === 'watermelondb' && styles.resultWinner,
                      ]}>
                      {result.watermelonDB?.toFixed(2)}ms
                      {result.winner === 'watermelondb' && ' ✓'}
                    </Text>
                  </View>
                  <View style={styles.resultItem}>
                    <Text style={[styles.resultLabel, {color: '#FF6B6B'}]}>Quick SQLite</Text>
                    <Text
                      style={[
                        styles.resultValue,
                        result.winner === 'sqlite' && styles.resultWinner,
                      ]}>
                      {result.sqlite?.toFixed(2)}ms
                      {result.winner === 'sqlite' && ' ✓'}
                    </Text>
                  </View>
                  <View style={styles.resultItem}>
                    <Text style={[styles.resultLabel, {color: '#9B59B6'}]}>OP-SQLite</Text>
                    <Text
                      style={[
                        styles.resultValue,
                        result.winner === 'opsqlite' && styles.resultWinner,
                      ]}>
                      {result.opSqlite?.toFixed(2)}ms
                      {result.winner === 'opsqlite' && ' ✓'}
                    </Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Open Chat Buttons */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Test Chat Screens</Text>
          <View style={styles.chatButtonsColumn}>
            <TouchableOpacity
              style={[styles.chatButtonFull, {backgroundColor: '#25D366'}]}
              onPress={onOpenWatermelonChat}>
              <Text style={styles.chatButtonText}>WatermelonDB Chat</Text>
              <Text style={styles.chatButtonSubtext}>Built-in reactivity with observables</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.chatButtonFull, {backgroundColor: '#FF6B6B'}]}
              onPress={onOpenSQLiteChat}>
              <Text style={styles.chatButtonText}>Quick SQLite Chat</Text>
              <Text style={styles.chatButtonSubtext}>Polling-based updates</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.chatButtonFull, {backgroundColor: '#9B59B6'}]}
              onPress={onOpenOPSQLiteChat}>
              <Text style={styles.chatButtonText}>OP-SQLite + Zustand Chat</Text>
              <Text style={styles.chatButtonSubtext}>State management with selectors</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Key Differences */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Key Differences</Text>
          <View style={styles.comparisonTable}>
            {/* Header row */}
            <View style={styles.comparisonHeaderRow}>
              <Text style={styles.comparisonFeatureHeader}>Feature</Text>
              <Text style={[styles.comparisonValueHeader, {color: '#25D366'}]}>WM</Text>
              <Text style={[styles.comparisonValueHeader, {color: '#FF6B6B'}]}>QS</Text>
              <Text style={[styles.comparisonValueHeader, {color: '#9B59B6'}]}>OP</Text>
            </View>
            <View style={styles.comparisonRow}>
              <Text style={styles.comparisonFeature}>Reactivity</Text>
              <Text style={[styles.comparisonValue, {color: '#25D366'}]}>Observable</Text>
              <Text style={[styles.comparisonValue, {color: '#FF6B6B'}]}>Polling</Text>
              <Text style={[styles.comparisonValue, {color: '#9B59B6'}]}>Zustand</Text>
            </View>
            <View style={styles.comparisonRow}>
              <Text style={styles.comparisonFeature}>Re-renders</Text>
              <Text style={[styles.comparisonValue, {color: '#25D366'}]}>Auto</Text>
              <Text style={[styles.comparisonValue, {color: '#FF6B6B'}]}>Manual</Text>
              <Text style={[styles.comparisonValue, {color: '#9B59B6'}]}>Selective</Text>
            </View>
            <View style={styles.comparisonRow}>
              <Text style={styles.comparisonFeature}>Query</Text>
              <Text style={[styles.comparisonValue, {color: '#25D366'}]}>Type-safe</Text>
              <Text style={[styles.comparisonValue, {color: '#FF6B6B'}]}>Raw SQL</Text>
              <Text style={[styles.comparisonValue, {color: '#9B59B6'}]}>Raw SQL</Text>
            </View>
            <View style={styles.comparisonRow}>
              <Text style={styles.comparisonFeature}>Migrations</Text>
              <Text style={[styles.comparisonValue, {color: '#25D366'}]}>Built-in</Text>
              <Text style={[styles.comparisonValue, {color: '#FF6B6B'}]}>Manual</Text>
              <Text style={[styles.comparisonValue, {color: '#9B59B6'}]}>Manual</Text>
            </View>
            <View style={styles.comparisonRow}>
              <Text style={styles.comparisonFeature}>Sync</Text>
              <Text style={[styles.comparisonValue, {color: '#25D366'}]}>Built-in</Text>
              <Text style={[styles.comparisonValue, {color: '#FF6B6B'}]}>None</Text>
              <Text style={[styles.comparisonValue, {color: '#9B59B6'}]}>None</Text>
            </View>
            <View style={styles.comparisonRow}>
              <Text style={styles.comparisonFeature}>Bundle Size</Text>
              <Text style={[styles.comparisonValue, {color: '#25D366'}]}>Larger</Text>
              <Text style={[styles.comparisonValue, {color: '#FF6B6B'}]}>Small</Text>
              <Text style={[styles.comparisonValue, {color: '#9B59B6'}]}>Small</Text>
            </View>
          </View>
        </View>

        <View style={{height: 40}} />
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B141A',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#1F2C34',
  },
  backButton: {
    padding: 8,
  },
  backButtonText: {
    color: '#FFFFFF',
    fontSize: 24,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '600',
    marginLeft: 12,
  },
  content: {
    flex: 1,
    padding: 16,
  },
  legendContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 20,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
  },
  legendDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 8,
  },
  legendText: {
    color: '#FFFFFF',
    fontSize: 14,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    color: '#8696A0',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 12,
    textTransform: 'uppercase',
  },
  countSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  countButton: {
    flex: 1,
    paddingVertical: 12,
    marginHorizontal: 4,
    backgroundColor: '#1F2C34',
    borderRadius: 8,
    alignItems: 'center',
  },
  countButtonActive: {
    backgroundColor: '#25D366',
  },
  countButtonText: {
    color: '#8696A0',
    fontSize: 14,
    fontWeight: '600',
  },
  countButtonTextActive: {
    color: '#FFFFFF',
  },
  actionButton: {
    paddingVertical: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 12,
  },
  seedButton: {
    backgroundColor: '#2A3942',
  },
  benchmarkButton: {
    backgroundColor: '#005C4B',
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  currentTestContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    backgroundColor: '#1F2C34',
    borderRadius: 8,
    marginBottom: 16,
  },
  currentTestText: {
    color: '#FFFFFF',
    marginLeft: 12,
    fontSize: 14,
  },
  scoreContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
    backgroundColor: '#1F2C34',
    borderRadius: 8,
    marginBottom: 16,
  },
  scoreItem: {
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  scoreValue: {
    fontSize: 36,
    fontWeight: 'bold',
  },
  scoreLabel: {
    color: '#8696A0',
    fontSize: 12,
    marginTop: 4,
  },
  scoreVs: {
    color: '#8696A0',
    fontSize: 16,
    fontWeight: '600',
  },
  resultCard: {
    backgroundColor: '#1F2C34',
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
  },
  resultName: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 12,
  },
  resultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  resultItem: {
    flex: 1,
  },
  resultLabel: {
    fontSize: 12,
    marginBottom: 4,
  },
  resultValue: {
    color: '#FFFFFF',
    fontSize: 14,
  },
  resultWinner: {
    fontWeight: 'bold',
  },
  chatButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  chatButtonsColumn: {
    flexDirection: 'column',
  },
  chatButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginHorizontal: 4,
  },
  chatButtonFull: {
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 10,
  },
  chatButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  chatButtonSubtext: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 11,
    marginTop: 2,
  },
  comparisonTable: {
    backgroundColor: '#1F2C34',
    borderRadius: 8,
    padding: 16,
  },
  comparisonHeaderRow: {
    flexDirection: 'row',
    paddingVertical: 8,
    borderBottomWidth: 2,
    borderBottomColor: '#3A4A52',
    marginBottom: 4,
  },
  comparisonFeatureHeader: {
    flex: 1.5,
    color: '#8696A0',
    fontSize: 11,
    fontWeight: '600',
  },
  comparisonValueHeader: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  comparisonRow: {
    flexDirection: 'row',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#2A3942',
  },
  comparisonFeature: {
    flex: 1.5,
    color: '#FFFFFF',
    fontSize: 12,
  },
  comparisonValue: {
    flex: 1,
    fontSize: 10,
    textAlign: 'center',
  },
});

export default BenchmarkScreen;
