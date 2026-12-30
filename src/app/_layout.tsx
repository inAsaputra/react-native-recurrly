import { useEffect, useRef } from 'react';
import { ClerkProvider, useAuth, useUser } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { SplashScreen, Stack, useGlobalSearchParams, usePathname, useRouter, useSegments } from 'expo-router';
import { useFonts } from 'expo-font';
import { PostHogProvider } from 'posthog-react-native';
import { posthog } from '../config/posthog';
import '../../global.css';

SplashScreen.preventAutoHideAsync();

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? '';

if (!publishableKey) {
    throw new Error('Missing EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY. Add it to your .env file.');
}

export default function RootLayout() {
    const appTree = (
        <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
            <RootNavigation />
        </ClerkProvider>
    );

    return posthog ? <PostHogProvider client={posthog}>{appTree}</PostHogProvider> : appTree;
}

function RootNavigation() {
    const [fontsLoaded, fontError] = useFonts({
        'sans-light': require('../../assets/fonts/PlusJakartaSans-Light.ttf'),
        'sans-regular': require('../../assets/fonts/PlusJakartaSans-Regular.ttf'),
        'sans-medium': require('../../assets/fonts/PlusJakartaSans-Medium.ttf'),
        'sans-semibold': require('../../assets/fonts/PlusJakartaSans-SemiBold.ttf'),
        'sans-bold': require('../../assets/fonts/PlusJakartaSans-Bold.ttf'),
        'sans-extrabold': require('../../assets/fonts/PlusJakartaSans-ExtraBold.ttf'),
    });
    const { isLoaded, isSignedIn } = useAuth();
    const { user } = useUser();
    const identifiedUserId = useRef<string | null>(null);
    const segments = useSegments();
    const router = useRouter();
    const pathname = usePathname();
    const params = useGlobalSearchParams();
    const isReady = (fontsLoaded || Boolean(fontError)) && isLoaded;

    // Identify once when Clerk reports a signed-in user; reset when they sign out.
    useEffect(() => {
        if (!isLoaded) {
            return;
        }

        if (isSignedIn && user?.id) {
            if (identifiedUserId.current !== user.id) {
                const email = user.primaryEmailAddress?.emailAddress;
                const name = user.fullName;
                posthog?.identify(user.id, {
                    ...(email ? { email } : {}),
                    ...(name ? { name } : {}),
                });
                identifiedUserId.current = user.id;
            }
        } else if (!isSignedIn && identifiedUserId.current !== null) {
            posthog?.reset();
            identifiedUserId.current = null;
        }
    }, [isLoaded, isSignedIn, user]);

    // expo-router does not autocapture navigation, so record screen views manually.
    useEffect(() => {
        if (!isReady) {
            return;
        }

        posthog?.screen(pathname, params as Record<string, string | string[]>);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isReady, pathname]);

    useEffect(() => {
        if (isReady) {
            void SplashScreen.hideAsync();
        }
    }, [isReady]);

    useEffect(() => {
        if (!isReady) {
            return;
        }

        const inAuthGroup = segments[0] === '(auth)';

        if (!isSignedIn && !inAuthGroup) {
            router.replace('/(auth)/sign-in');
        } else if (isSignedIn && inAuthGroup) {
            router.replace('/(tabs)');
        }
    }, [isReady, isSignedIn, router, segments]);

    if (!isReady) {
        return null;
    }

    return (
        <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="(auth)/sign-in" />
            <Stack.Screen name="(auth)/sign-up" />
            <Stack.Screen name="(auth)/forgot-password" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="onboarding" />
        </Stack>
    );
}