import '../../../global.css';
import {FlatList, Image, Pressable, Text, View} from "react-native";
import {SafeAreaView as RNSafeAreaView} from "react-native-safe-area-context";
import { styled } from "nativewind";
import {HOME_BALANCE, HOME_SUBSCRIPTIONS, HOME_USER, UPCOMING_SUBSCRIPTIONS} from "../../../constants/data";
import images from "../../../constants/image";
import {icons} from "../../../constants/icons";
import {formatCurrency} from "../../../lib/utils";
import dayjs from "dayjs";
import ListHeading from "../../../components/ListHeading";
import UpcomingSubscriptionsCard from "../../../components/UpcomingSubscriptionsCard";
import SubscriptionCard from "../../../components/SubscriptionCard";
import CreateSubscriptionModal from "../../components/CreateSubscriptionModal";
import {useState} from  "react";
import {posthog} from "../../config/posthog";
const SafeAreaView = styled(RNSafeAreaView);

export default function App() {
    const [expandedSubscriptionId, setExpandedSubscriptionId] = useState<string | null > (null);
    const [subscriptions, setSubscriptions] = useState<Subscription[]>(HOME_SUBSCRIPTIONS);
    const [isCreateModalVisible, setIsCreateModalVisible] = useState(false);

  return (
      <SafeAreaView className="flex-1 bg-background p-5">
              <FlatList
                        ListHeaderComponent={()=> (
                            <>
                                <View className="home-header">
                                    <View className="home-user">
                                        <Image source={images.sekiro} className="home-avatar"/>
                                        <Text className="home-user-name">{HOME_USER.name}</Text>
                                    </View>
                                    <Pressable
                                        accessibilityLabel="Add subscription"
                                        accessibilityRole="button"
                                        className="active:opacity-70"
                                        hitSlop={8}
                                        onPress={() => setIsCreateModalVisible(true)}
                                    >
                                        <Image source={icons.add} className="home-add-icon"/>
                                    </Pressable>
                                </View>
                                <View className="home-balance-card">
                                    <Text className="home-balance-label">Balance</Text>

                                    <View className="home-balance-row">
                                        <Text className="home-balance-amount">
                                            {formatCurrency(HOME_BALANCE.amount)}
                                        </Text>
                                        <Text className="home-balance-date">
                                            {dayjs(HOME_BALANCE.nextRenewalDate).format('DD/MM')}
                                        </Text>
                                    </View>
                                </View>
                                <View className="mb-5">
                                    <ListHeading title="Upcoming"/>
                                    <FlatList data={UPCOMING_SUBSCRIPTIONS}
                                              renderItem={({item}) =>
                                                  (<UpcomingSubscriptionsCard {...item}/>)}
                                              keyExtractor={(item)=>item.id}
                                              horizontal
                                              showsHorizontalScrollIndicator={false}
                                              ListEmptyComponent={<Text className="home-empty-state">No Upcoming Renewals Yet.</Text>}

                                    />
                                </View>
                                <ListHeading title="All Subscriptions"/>

                            </>
                        ) }
                        data={subscriptions}
                        keyExtractor={(item) => item.id}
                        renderItem={({item}) => (
                            <SubscriptionCard
                                {...item}
                                expanded={expandedSubscriptionId === item.id}
                                onPress={() => {
                                    posthog?.capture('subscription_card_toggled', {
                                        subscription_id: item.id,
                                        subscription_name: item.name,
                                        category: item.category ?? null,
                                        billing: item.billing,
                                        expanded: expandedSubscriptionId !== item.id,
                                    });
                                    setExpandedSubscriptionId((currentId) =>
                                        (currentId === item.id ? null : item.id));
                                }}
                                />
                        )}
                        extraData={expandedSubscriptionId}
                        ItemSeparatorComponent={() => <View className="h-4"/>}
                        showsVerticalScrollIndicator={false}
                        ListEmptyComponent={<Text className="home-empty-state">No subscription yet.</Text>}
                        contentContainerClassName="pb-30"
              />
          <CreateSubscriptionModal
              onClose={() => setIsCreateModalVisible(false)}
              onCreate={(subscription) => setSubscriptions((current) => [subscription, ...current])}
              visible={isCreateModalVisible}
          />
      </SafeAreaView>
  );
}