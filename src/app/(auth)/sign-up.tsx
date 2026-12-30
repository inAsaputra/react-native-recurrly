import { useAuth, useSignUp } from '@clerk/expo';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { posthog } from '../../config/posthog';
import { appLogger } from '../../config/logger';
import { Text, View } from 'react-native';
import {
    AuthButton,
    AuthError,
    AuthField,
    AuthLink,
    AuthPasswordField,
    AuthScreen,
    AuthTextButton,
} from '../../components/auth-ui';
import {
    getAuthErrorMessage,
    validateEmailAddress,
    validatePassword,
    validateVerificationCode,
} from '../../lib/auth-validation';

const resendDelaySeconds = 30;

export default function SignUp() {
    const { isLoaded } = useAuth();
    const { signUp, fetchStatus } = useSignUp();
    const router = useRouter();
    const [emailAddress, setEmailAddress] = useState('');
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [isVerifying, setIsVerifying] = useState(false);
    const [hasSentCode, setHasSentCode] = useState(false);
    const [emailError, setEmailError] = useState<string | undefined>();
    const [passwordError, setPasswordError] = useState<string | undefined>();
    const [formError, setFormError] = useState<string | null>(null);
    const [resendSeconds, setResendSeconds] = useState(0);
    const isBusy = fetchStatus === 'fetching';

    useEffect(() => {
        if (resendSeconds <= 0) {
            return;
        }

        const timer = setTimeout(() => {
            setResendSeconds((seconds) => Math.max(0, seconds - 1));
        }, 1000);

        return () => clearTimeout(timer);
    }, [resendSeconds]);

    const sendVerificationCode = async () => {
        const { error } = await signUp.verifications.sendEmailCode();

        if (error) {
            setFormError(getAuthErrorMessage(error, 'We could not send a verification email. Please try again.'));
            return;
        }

        setHasSentCode(true);
        setResendSeconds(resendDelaySeconds);
    };

    const handleSignUp = async () => {
        const nextEmailError = validateEmailAddress(emailAddress);
        const nextPasswordError = validatePassword(password);
        setEmailError(nextEmailError);
        setPasswordError(nextPasswordError);
        setFormError(null);

        if (nextEmailError || nextPasswordError || isBusy) {
            return;
        }

        try {
            const { error } = await signUp.password({
                emailAddress: emailAddress.trim(),
                password,
            });

            if (error) {
                setFormError(getAuthErrorMessage(error, 'We could not create your account. Check your details and try again.'));
                return;
            }

            setIsVerifying(true);
            await sendVerificationCode();
        } catch (error) {
            setFormError(getAuthErrorMessage(error, 'We could not create your account. Please try again.'));
        }
    };

    const handleVerify = async () => {
        const codeError = validateVerificationCode(code);
        setFormError(codeError ?? null);

        if (codeError || !hasSentCode || isBusy) {
            return;
        }

        try {
            const { error } = await signUp.verifications.verifyEmailCode({ code: code.trim() });

            if (error) {
                setFormError(getAuthErrorMessage(error, 'That code could not be verified. Check it and try again.'));
                return;
            }

            if (signUp.status !== 'complete') {
                const missingFields = signUp.missingFields.map((field) => field.replaceAll('_', ' '));
                const detail = missingFields.length > 0 ? ` Still needed: ${missingFields.join(', ')}.` : '';
                setFormError(`Your account needs additional details before setup can finish.${detail}`);
                return;
            }

            const { error: finalizeError } = await signUp.finalize();

            if (finalizeError) {
                appLogger.error('sign-up finalize failed after email verification');
                setFormError(getAuthErrorMessage(finalizeError, 'Your account is ready, but we could not sign you in. Please sign in to continue.'));
                router.replace('/(auth)/sign-in');
                return;
            }

            posthog?.capture('user_signed_up');
            appLogger.info('sign-up completed');
            router.replace('/(tabs)');
        } catch (error) {
            setFormError(getAuthErrorMessage(error, 'We could not verify your email. Please try again.'));
        }
    };

    const handleResendCode = async () => {
        setFormError(null);

        try {
            await sendVerificationCode();
        } catch (error) {
            setFormError(getAuthErrorMessage(error, 'We could not send another code. Please try again.'));
        }
    };

    const handleChangeEmail = async () => {
        setFormError(null);

        try {
            const { error } = await signUp.reset();

            if (error) {
                setFormError(getAuthErrorMessage(error, 'We could not restart sign-up. Please try again.'));
                return;
            }

            setIsVerifying(false);
            setHasSentCode(false);
            setCode('');
            setPassword('');
            setResendSeconds(0);
        } catch (error) {
            setFormError(getAuthErrorMessage(error, 'We could not restart sign-up. Please try again.'));
        }
    };

    if (!isLoaded) {
        return null;
    }

    return (
        <AuthScreen
            title={isVerifying ? 'Check your email' : 'Create your account'}
            description={isVerifying
                ? `Enter the code sent to ${emailAddress.trim()} to verify your email.`
                : 'Keep every renewal and subscription in one clear view.'}
        >
            {isVerifying ? (
                <View className="gap-4">
                    <AuthField
                        autoCapitalize="characters"
                        autoComplete="one-time-code"
                        keyboardType="number-pad"
                        label="Verification code"
                        onChangeText={(value) => {
                            setCode(value);
                            setFormError(null);
                        }}
                        placeholder="Enter your code"
                        textContentType="oneTimeCode"
                        value={code}
                    />
                    <AuthError message={formError} />
                    <AuthButton
                        disabled={!code.trim() || !hasSentCode}
                        label="Verify email"
                        loading={isBusy}
                        onPress={handleVerify}
                    />
                    <AuthTextButton
                        disabled={isBusy || resendSeconds > 0}
                        label={resendSeconds > 0 ? `Send another code in ${resendSeconds}s` : hasSentCode ? 'Resend code' : 'Send code'}
                        onPress={handleResendCode}
                    />
                    <AuthTextButton disabled={isBusy} label="Use a different email" onPress={handleChangeEmail} />
                </View>
            ) : (
                <View className="gap-4">
                    <AuthField
                        autoCapitalize="none"
                        autoComplete="email"
                        error={emailError}
                        keyboardType="email-address"
                        label="Email address"
                        onChangeText={(value) => {
                            setEmailAddress(value);
                            setEmailError(undefined);
                            setFormError(null);
                        }}
                        placeholder="you@example.com"
                        returnKeyType="next"
                        textContentType="emailAddress"
                        value={emailAddress}
                    />
                    <AuthPasswordField
                        autoCapitalize="none"
                        autoComplete="new-password"
                        error={passwordError}
                        label="Password"
                        onChangeText={(value) => {
                            setPassword(value);
                            setPasswordError(undefined);
                            setFormError(null);
                        }}
                        onSubmitEditing={handleSignUp}
                        placeholder="Choose a password"
                        returnKeyType="done"
                        textContentType="newPassword"
                        value={password}
                    />
                    <Text className="font-sans text-sm leading-5 text-muted-foreground">
                        Choose a password you do not use for other accounts.
                    </Text>
                    <AuthError message={formError} />
                    <AuthButton
                        disabled={!emailAddress.trim() || !password}
                        label="Create account"
                        loading={isBusy}
                        onPress={handleSignUp}
                    />
                </View>
            )}
            <View nativeID="clerk-captcha" />
            <AuthLink href="/(auth)/sign-in">
                {isVerifying ? 'Back to sign in' : 'Already have an account? Sign in'}
            </AuthLink>
        </AuthScreen>
    );
}