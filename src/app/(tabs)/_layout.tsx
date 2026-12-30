import { useEffect, useState } from "react";
import { Keyboard, Image, View } from "react-native";
import { Tabs, Redirect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@clerk/expo";
import clsx from "clsx";
import { tabs } from "../../../constants/data";
import { colors, components } from "../../../constants/theme";

const tabBar = components.tabBar;

const TabIcon = ({ focused, icon }: TabIconProps) => {
    return (
        <View className="tabs-icon">
            <View className={clsx("tabs-pill", focused && "tabs-active")}>
                <Image source={icon} resizeMode="contain" className="tabs-glyph" />
            </View>
        </View>
    );
};

const TabLayout = () => {
    const { isSignedIn, isLoaded } = useAuth();
    const insets = useSafeAreaInsets();
    const [keyboardVisible, setKeyboardVisible] = useState(false);

    useEffect(() => {
        let hideTimer: ReturnType<typeof setTimeout> | null = null;

        const showSub = Keyboard.addListener("keyboardDidShow", () => {
            if (hideTimer) clearTimeout(hideTimer);
            setKeyboardVisible(true);
        });

        const hideSub = Keyboard.addListener("keyboardDidHide", () => {
            if (hideTimer) clearTimeout(hideTimer);
            hideTimer = setTimeout(() => {
                setKeyboardVisible(false);
            }, 280);
        });

        return () => {
            if (hideTimer) clearTimeout(hideTimer);
            showSub.remove();
            hideSub.remove();
        };
    }, []);

    if (!isLoaded) {
        return null;
    }

    if (!isSignedIn) {
        return <Redirect href="/(auth)/sign-in" />;
    }

    const bottomOffset = Math.max(insets.bottom, tabBar.horizontalInset);

    return (
        <Tabs
            screenOptions={{
                headerShown: false,
                tabBarShowLabel: false,
                tabBarStyle: keyboardVisible
                    ? { display: "none" }
                    : {
                        position: 'absolute',
                        bottom: bottomOffset,
                        left: tabBar.horizontalInset,
                        right: tabBar.horizontalInset,
                        height: tabBar.height,
                        borderRadius: tabBar.radius,
                        marginHorizontal: tabBar.horizontalInset,
                        backgroundColor: colors.primary,
                        borderTopWidth: 0,
                        elevation: 0,
                    },
                tabBarItemStyle: {
                    paddingVertical: tabBar.height / 2 - tabBar.iconFrame / 1.6,
                },
                tabBarIconStyle: {
                    width: tabBar.iconFrame,
                    height: tabBar.iconFrame,
                    alignItems: "center",
                },
            }}
        >
            {tabs.map((tab) => (
                <Tabs.Screen
                    key={tab.name}
                    name={tab.name}
                    options={{
                        title: tab.title,
                        tabBarIcon: ({ focused }) => (
                            <TabIcon focused={focused} icon={tab.icon} />
                        ),
                    }}
                />
            ))}
        </Tabs>
    );
};

export default TabLayout;