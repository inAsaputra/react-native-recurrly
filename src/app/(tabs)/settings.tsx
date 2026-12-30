import { useClerk, useUser } from '@clerk/expo';
import { useState } from 'react';
import { Text, View } from 'react-native';
import {SafeAreaView as RNSafeAreaView} from "react-native-safe-area-context";
import { styled } from "nativewind";
import { AuthButton, AuthError } from '../../components/auth-ui';
import { posthog } from '../../config/posthog';
import { appLogger } from '../../config/logger';
const SafeAreaView = styled(RNSafeAreaView);


const Settings = () => {
    const clerk = useClerk();
    const { user } = useUser();
    const [isSigningOut, setIsSigningOut] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSignOut = async () => {
        setError(null);
        setIsSigningOut(true);

        try {
            // Capture before sign-out so the event is attributed to the signed-in user.
            posthog?.capture('user_signed_out');
            appLogger.info('user sign-out requested');
            await clerk.signOut();
        } catch (signOutError) {
            appLogger.error('user sign-out failed');
            setError(signOutError instanceof Error ? signOutError.message : 'Unable to sign out. Please try again.');
            setIsSigningOut(false);
        }
    };

    return (
        <SafeAreaView className="flex-1 bg-background p-5">
            <Text className="mb-6 text-2xl font-sans-bold text-primary">Account</Text>
            <View className="mb-8">
                <Text className="text-base font-sans-semibold text-primary">Signed in as</Text>
                <Text className="mt-2 text-base text-muted-foreground">
                    {user?.primaryEmailAddress?.emailAddress ?? user?.fullName ?? 'Your account'}
                </Text>
            </View>
            <AuthError message={error} />
            <AuthButton label="Sign out" loading={isSigningOut} onPress={handleSignOut} />
        </SafeAreaView>
    )
}
export default Settings;
