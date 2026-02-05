/**
 * Benchmark Comparison Screen
 * Compares WatermelonDB vs Raw SQLite performance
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

// SQLite imports
import {
  initDatabase as initSQLite,
  resetAndSeedSQLite,
  getMessages as getSQLiteMessages,
  insertMessage as insertSQLiteMessage,
  clearMessages as clearSQLiteMessages,
} from './sqlite';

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
  winner: 'watermelondb' | 'sqlite' | 'tie' | null;
}

interface BenchmarkScreenProps {
  onOpenWatermelonChat: () => void;
  onOpenSQLiteChat: () => void;
  onBack: () => void;
}

const BenchmarkScreen = ({
  onOpenWatermelonChat,
  onOpenSQLiteChat,
  onBack,
}: BenchmarkScreenProps) => {
  const [isRunning, setIsRunning] = useState(false);
  const [currentTest, setCurrentTest] = useState<string | null>(null);
  const [results, setResults] = useState<BenchmarkResult[]>([]);
  const [messageCount, setMessageCount] = useState(1000);

  // Seed databases with test data
  const seedDatabases = useCallback(async () => {
    setIsRunning(true);
    setCurrentTest('Seeding databases...');
    setResults([]);

    try {
      // Seed SQLite (synchronous)
      setCurrentTest('Seeding SQLite...');
      initSQLite();
      const sqliteResult = resetAndSeedSQLite({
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
          winner: wmTotalTime < sqliteResult.totalTime ? 'watermelondb' : 'sqlite',
        },
      ]);

      Alert.alert('Seed Complete', `Seeded ${messageCount} messages in both databases`);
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
      // Initialize SQLite
      initSQLite();

      // Test 1: Initial query (30 messages)
      setCurrentTest('Testing initial query (30 messages)...');

      // SQLite (synchronous)
      const {queryTime: sqliteInitial} = getSQLiteMessages(TEST_CONVERSATION_ID, 30);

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
        winner: wmInitialTime < sqliteInitial ? 'watermelondb' : 'sqlite',
      });

      // Test 2: Pagination query
      setCurrentTest('Testing pagination query...');

      const oldTimestamp = Date.now() - 15 * 24 * 60 * 60 * 1000; // 15 days ago

      // SQLite (synchronous)
      const {queryTime: sqlitePagination} = getSQLiteMessages(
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
        winner: wmPaginationTime < sqlitePagination ? 'watermelondb' : 'sqlite',
      });

      // Test 3: Count query
      setCurrentTest('Testing count query...');

      // SQLite
      const sqliteCountStart = performance.now();
      getSQLiteMessages(TEST_CONVERSATION_ID, 1);
      const sqliteCountTime = performance.now() - sqliteCountStart;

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
        winner: wmCountTime < sqliteCountTime ? 'watermelondb' : 'sqlite',
      });

      // Test 4: Single insert
      setCurrentTest('Testing single insert...');

      // SQLite (synchronous)
      const {insertTime: sqliteInsert} = insertSQLiteMessage(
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
        winner: wmInsertTime < sqliteInsert ? 'watermelondb' : 'sqlite',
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
    results.forEach(r => {
      if (r.winner === 'watermelondb') wmWins++;
      if (r.winner === 'sqlite') sqliteWins++;
    });
    return {wmWins, sqliteWins};
  };

  const {wmWins, sqliteWins} = countWins();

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
            <Text style={styles.legendText}>Raw SQLite</Text>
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
                <Text style={styles.scoreLabel}>SQLite</Text>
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
                    <Text style={[styles.resultLabel, {color: '#FF6B6B'}]}>SQLite</Text>
                    <Text
                      style={[
                        styles.resultValue,
                        result.winner === 'sqlite' && styles.resultWinner,
                      ]}>
                      {result.sqlite?.toFixed(2)}ms
                      {result.winner === 'sqlite' && ' ✓'}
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
          <View style={styles.chatButtons}>
            <TouchableOpacity
              style={[styles.chatButton, {backgroundColor: '#25D366'}]}
              onPress={onOpenWatermelonChat}>
              <Text style={styles.chatButtonText}>WatermelonDB Chat</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.chatButton, {backgroundColor: '#FF6B6B'}]}
              onPress={onOpenSQLiteChat}>
              <Text style={styles.chatButtonText}>SQLite Chat</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Key Differences */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Key Differences</Text>
          <View style={styles.comparisonTable}>
            <View style={styles.comparisonRow}>
              <Text style={styles.comparisonFeature}>Reactivity</Text>
              <Text style={[styles.comparisonValue, {color: '#25D366'}]}>Built-in</Text>
              <Text style={[styles.comparisonValue, {color: '#FF6B6B'}]}>Polling</Text>
            </View>
            <View style={styles.comparisonRow}>
              <Text style={styles.comparisonFeature}>Lazy Loading</Text>
              <Text style={[styles.comparisonValue, {color: '#25D366'}]}>Auto</Text>
              <Text style={[styles.comparisonValue, {color: '#FF6B6B'}]}>Manual</Text>
            </View>
            <View style={styles.comparisonRow}>
              <Text style={styles.comparisonFeature}>Query Builder</Text>
              <Text style={[styles.comparisonValue, {color: '#25D366'}]}>Type-safe</Text>
              <Text style={[styles.comparisonValue, {color: '#FF6B6B'}]}>Raw SQL</Text>
            </View>
            <View style={styles.comparisonRow}>
              <Text style={styles.comparisonFeature}>Migrations</Text>
              <Text style={[styles.comparisonValue, {color: '#25D366'}]}>Built-in</Text>
              <Text style={[styles.comparisonValue, {color: '#FF6B6B'}]}>Manual</Text>
            </View>
            <View style={styles.comparisonRow}>
              <Text style={styles.comparisonFeature}>Sync Support</Text>
              <Text style={[styles.comparisonValue, {color: '#25D366'}]}>Built-in</Text>
              <Text style={[styles.comparisonValue, {color: '#FF6B6B'}]}>None</Text>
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
  chatButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginHorizontal: 4,
  },
  chatButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  comparisonTable: {
    backgroundColor: '#1F2C34',
    borderRadius: 8,
    padding: 16,
  },
  comparisonRow: {
    flexDirection: 'row',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#2A3942',
  },
  comparisonFeature: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
  },
  comparisonValue: {
    flex: 1,
    fontSize: 12,
    textAlign: 'center',
  },
});

export default BenchmarkScreen;
