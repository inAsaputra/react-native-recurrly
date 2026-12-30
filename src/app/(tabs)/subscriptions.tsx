import {Text, View, TextInput, FlatList, Pressable} from 'react-native'
import {SafeAreaView as RNSafeAreaView} from "react-native-safe-area-context";
import { styled } from "nativewind";
import { useState } from "react";
import SubscriptionCard from "../../../components/SubscriptionCard";
import { useSubscriptionStore } from "../../../lib/subscriptionStore";
import { colors } from "../../../constants/theme";

const SafeAreaView = styled(RNSafeAreaView);

const Subscriptions = () => {
    const [searchQuery, setSearchQuery] = useState("");
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const { subscriptions } = useSubscriptionStore();
    const normalizedSearchQuery = searchQuery.trim().toLowerCase();

    const filteredSubscriptions = subscriptions.filter((subscription) =>
        [subscription.name, subscription.category, subscription.plan].some((value) =>
            value?.toLowerCase().includes(normalizedSearchQuery) ?? false
        )
    );

    return (
        <SafeAreaView className="flex-1 bg-background">
            <FlatList
                data={filteredSubscriptions}
                keyExtractor={(item) => item.id}
                ListHeaderComponent={
                    <View className="pt-5">
                        <Text className="mb-5 text-3xl font-sans-bold text-primary">Subscriptions</Text>
                        <TextInput
                            accessibilityLabel="Search subscriptions"
                            autoCapitalize="none"
                            autoCorrect={false}
                            className="mb-4 rounded-xl border border-border bg-card px-4 py-3 font-sans-medium text-primary"
                            placeholder="Search by name, category, or plan"
                            placeholderTextColor={colors.mutedForeground}
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                            returnKeyType="search"
                        />
                    </View>
                }
                renderItem={({ item }) => (
                    <SubscriptionCard
                        {...item}
                        expanded={expandedId === item.id}
                        onPress={() => setExpandedId(expandedId === item.id ? null : item.id)}
                    />
                )}
                ListEmptyComponent={
                    <View className="items-center gap-2 py-8">
                        <Text className="text-center font-sans-medium text-muted-foreground">
                            {normalizedSearchQuery
                                ? `No subscriptions found for “${searchQuery.trim()}”.`
                                : "No subscriptions yet."}
                        </Text>
                        {normalizedSearchQuery ? (
                            <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Clear subscription search"
                                onPress={() => setSearchQuery("")}
                                className="rounded-full px-3 py-2 active:opacity-70"
                            >
                                <Text className="font-sans-semibold text-accent">Clear search</Text>
                            </Pressable>
                        ) : null}
                    </View>
                }
                contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 20, gap: 12 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
            />
        </SafeAreaView>
    )
}
export default Subscriptions