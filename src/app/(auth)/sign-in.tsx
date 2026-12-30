import { useAuth, useSignIn } from '@clerk/expo';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { posthog } from '../../config/posthog';
import { appLogger } from '../../config/logger';
import { Pressable, Text, View } from 'react-native';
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

type SignInStep = 'credentials' | 'mfa' | 'device-trust';
type MfaMethod = 'totp' | 'phone_code' | 'backup_code' | 'email_code';

const resendDelaySeconds = 30;

export default function SignIn() {
    const { isLoaded } = useAuth();
    const { signIn, fetchStatus } = useSignIn();
    const router = useRouter();
    const [step, setStep] = useState<SignInStep>('credentials');
    const [emailAddress, setEmailAddress] = useState('');
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [mfaMethod, setMfaMethod] = useState<MfaMethod>('totp');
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

    const supportedMfaMethods = () =>
        signIn.supportedSecondFactors
            .map(({ strategy }) => strategy)
            .filter(
                (strategy): strategy is MfaMethod =>
                    strategy === 'totp' || strategy === 'phone_code' || strategy === 'backup_code' || strategy === 'email_code',
            );

    const finalizeSignIn = async () => {
        const { error } = await signIn.finalize();

        if (error) {
            appLogger.error('sign-in finalize failed', { step });
            setFormError(getAuthErrorMessage(error, 'We could not finish signing you in. Please try again.'));
            return;
        }

        posthog?.capture('user_signed_in', { used_second_factor: step !== 'credentials' });
        appLogger.info('sign-in completed', { used_second_factor: step !== 'credentials' });
        router.replace('/(tabs)');
    };

    const selectMfaMethod = async (method: MfaMethod) => {
        setMfaMethod(method);
        setCode('');
        setFormError(null);

        if (method !== 'phone_code' && method !== 'email_code') {
            setResendSeconds(0);
            return;
        }

        try {
            const { error } = method === 'phone_code'
                ? await signIn.mfa.sendPhoneCode()
                : await signIn.mfa.sendEmailCode();

            if (error) {
                setFormError(getAuthErrorMessage(error, 'We could not send a verification code. Please try again.'));
                return;
            }

            setResendSeconds(resendDelaySeconds);
        } catch (error) {
            setFormError(getAuthErrorMessage(error, 'We could not send a verification code. Please try again.'));
        }
    };

    const continueSignIn = async () => {
        if (signIn.status === 'complete') {
            await finalizeSignIn();
            return;
        }

        if (signIn.status === 'needs_client_trust') {
            setStep('device-trust');
            setCode('');
            const { error } = await signIn.mfa.sendEmailCode();

            if (error) {
                setFormError(getAuthErrorMessage(error, 'We could not send a verification email. Please try again.'));
                return;
            }

            setResendSeconds(resendDelaySeconds);
            return;
        }

        if (signIn.status === 'needs_second_factor') {
            const methods = supportedMfaMethods();

            if (methods.length === 0) {
                setFormError('This account needs a verification method that is not available on this screen. Contact support for help.');
                return;
            }

            setStep('mfa');
            const initialMethod = methods.includes('totp')
                ? 'totp'
                : methods.includes('email_code')
                    ? 'email_code'
                    : methods.includes('phone_code')
                        ? 'phone_code'
                        : 'backup_code';
            await selectMfaMethod(initialMethod);
            return;
        }

        if (signIn.status === 'needs_new_password') {
            router.push('/(auth)/forgot-password');
            return;
        }

        setFormError('We could not complete this sign-in step. Please try again or contact support.');
    };

    const handleSignIn = async () => {
        const nextEmailError = validateEmailAddress(emailAddress);
        const nextPasswordError = validatePassword(password);
        setEmailError(nextEmailError);
        setPasswordError(nextPasswordError);
        setFormError(null);

        if (nextEmailError || nextPasswordError || isBusy) {
            return;
        }

        try {
            const { error } = await signIn.password({
                emailAddress: emailAddress.trim(),
                password,
            });

            if (error) {
                setFormError(getAuthErrorMessage(error, 'We could not sign you in. Check your details and try again.'));
                return;
            }

            await continueSignIn();
        } catch (error) {
            setFormError(getAuthErrorMessage(error, 'We could not sign you in. Please try again.'));
        }
    };

    const handleVerify = async () => {
        const codeError = validateVerificationCode(code);
        setFormError(codeError ?? null);

        if (codeError || isBusy) {
            return;
        }

        try {
            const result = step === 'device-trust'
                ? await signIn.mfa.verifyEmailCode({ code: code.trim() })
                : mfaMethod === 'totp'
                    ? await signIn.mfa.verifyTOTP({ code: code.trim() })
                    : mfaMethod === 'phone_code'
                        ? await signIn.mfa.verifyPhoneCode({ code: code.trim() })
                        : mfaMethod === 'email_code'
                            ? await signIn.mfa.verifyEmailCode({ code: code.trim() })
                            : await signIn.mfa.verifyBackupCode({ code: code.trim() });

            if (result.error) {
                setFormError(getAuthErrorMessage(result.error, 'That code could not be verified. Check it and try again.'));
                return;
            }

            await continueSignIn();
        } catch (error) {
            setFormError(getAuthErrorMessage(error, 'We could not verify that code. Please try again.'));
        }
    };

    const handleResendCode = async () => {
        setFormError(null);

        try {
            const { error } = step === 'device-trust' || mfaMethod === 'email_code'
                ? await signIn.mfa.sendEmailCode()
                : await signIn.mfa.sendPhoneCode();

            if (error) {
                setFormError(getAuthErrorMessage(error, 'We could not send another verification code. Please try again.'));
                return;
            }

            setResendSeconds(resendDelaySeconds);
        } catch (error) {
            setFormError(getAuthErrorMessage(error, 'We could not send another verification code. Please try again.'));
        }
    };

    const handleStartOver = async () => {
        try {
            const { error } = await signIn.reset();

            if (error) {
                setFormError(getAuthErrorMessage(error, 'We could not restart sign-in. Please try again.'));
                return;
            }

            setStep('credentials');
            setCode('');
            setFormError(null);
            setResendSeconds(0);
        } catch (error) {
            setFormError(getAuthErrorMessage(error, 'We could not restart sign-in. Please try again.'));
        }
    };

    const handleEmailChange = (value: string) => {
        setEmailAddress(value);
        setEmailError(undefined);
        setFormError(null);
    };

    const handlePasswordChange = (value: string) => {
        setPassword(value);
        setPasswordError(undefined);
        setFormError(null);
    };

    if (!isLoaded) {
        return null;
    }

    if (step === 'credentials') {
        return (
            <AuthScreen title="Welcome back" description="Sign in to see your subscriptions in one place.">
                <View className="gap-4">
                    <AuthField
                        autoCapitalize="none"
                        autoComplete="email"
                        error={emailError}
                        keyboardType="email-address"
                        label="Email address"
                        onChangeText={handleEmailChange}
                        placeholder="you@example.com"
                        returnKeyType="next"
                        textContentType="emailAddress"
                        value={emailAddress}
                    />
                    <AuthPasswordField
                        autoCapitalize="none"
                        autoComplete="current-password"
                        error={passwordError}
                        label="Password"
                        onChangeText={handlePasswordChange}
                        onSubmitEditing={handleSignIn}
                        placeholder="Enter your password"
                        returnKeyType="done"
                        textContentType="password"
                        value={password}
                    />
                    <View className="items-end">
                        <AuthLink className="mt-0 self-end" href="/(auth)/forgot-password">
                            Forgot password?
                        </AuthLink>
                    </View>
                    <AuthError message={formError} />
                    <AuthButton
                        disabled={!emailAddress.trim() || !password}
                        label="Sign in"
                        loading={isBusy}
                        onPress={handleSignIn}
                    />
                    <View className="mt-3 flex-row flex-wrap items-center justify-center gap-1">
                        <Text className="font-sans text-sm text-muted-foreground">New to Recurly?</Text>
                        <AuthLink className="mt-0" href="/(auth)/sign-up">
                            Create an account
                        </AuthLink>
                    </View>
                </View>
            </AuthScreen>
        );
    }

    const methodLabel = mfaMethod === 'totp'
        ? 'Authenticator app code'
        : mfaMethod === 'phone_code'
            ? 'Text message code'
            : mfaMethod === 'email_code'
                ? 'Email verification code'
                : 'Backup code';
    const verificationLabel = step === 'device-trust' ? 'Email verification code' : methodLabel;
    const verificationDescription = step === 'device-trust'
        ? `Enter the code sent to ${emailAddress.trim()} to verify this device.`
        : mfaMethod === 'email_code'
            ? `Enter the code sent to ${emailAddress.trim()}.`
            : mfaMethod === 'phone_code'
                ? 'Enter the text message code sent to your phone.'
                : 'Complete this extra step to keep your account secure.';
    const availableMethods = supportedMfaMethods();

    return (
        <AuthScreen
            title={step === 'device-trust' ? 'Confirm it’s you' : 'Two-step verification'}
            description={verificationDescription}
        >
            <View className="gap-4">
                {step === 'mfa' && availableMethods.length > 1 ? (
                    <View className="gap-2">
                        <Text className="font-sans-semibold text-sm text-primary">Choose a method</Text>
                        <View className="flex-row flex-wrap gap-2">
                            {availableMethods.map((method) => {
                                const label = method === 'totp'
                                    ? 'Authenticator app'
                                    : method === 'phone_code'
                                        ? 'Text message'
                                        : method === 'email_code'
                                            ? 'Email code'
                                            : 'Backup code';
                                const isSelected = mfaMethod === method;

                                return (
                                    <Pressable
                                        key={method}
                                        accessibilityRole="radio"
                                        accessibilityState={{ selected: isSelected }}
                                        className={`min-h-11 justify-center rounded-full border px-4 active:opacity-70 ${
                                            isSelected ? 'border-accent bg-accent/15' : 'border-border bg-card'
                                        }`}
                                        disabled={isBusy}
                                        onPress={() => void selectMfaMethod(method)}
                                    >
                                        <Text className="font-sans-semibold text-sm text-primary">{label}</Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                    </View>
                ) : null}
                <AuthField
                    autoCapitalize="characters"
                    autoComplete="one-time-code"
                    keyboardType={mfaMethod === 'backup_code' && step !== 'device-trust' ? 'default' : 'number-pad'}
                    label={verificationLabel}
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
                    disabled={!code.trim()}
                    label="Verify and continue"
                    loading={isBusy}
                    onPress={handleVerify}
                />
                {step === 'device-trust' || mfaMethod === 'phone_code' || mfaMethod === 'email_code' ? (
                    <AuthTextButton
                        disabled={isBusy || resendSeconds > 0}
                        label={resendSeconds > 0 ? `Send another code in ${resendSeconds}s` : 'Send another code'}
                        onPress={handleResendCode}
                    />
                ) : null}
                <AuthTextButton disabled={isBusy} label="Start over" onPress={handleStartOver} />
                <AuthLink href="/(auth)/forgot-password">Can’t access your verification method?</AuthLink>
            </View>
        </AuthScreen>
    );
}