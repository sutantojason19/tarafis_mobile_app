import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ImageBackground,
  TouchableWithoutFeedback,
  Keyboard,
  Image
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';

import AsyncStorage from '@react-native-async-storage/async-storage';
import API_BASE from '../config/api';

import LoginBg from '../assets/final_login_bg.png';
import LoginIcon from '../assets/login_icon_trans.png'

import { Ionicons } from '@expo/vector-icons';

export default function Login({ navigation }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [showPassword, setShowPass] = useState(false);

  const dismissKeyboard = () => {
    Keyboard.dismiss();
    setKeyboardVisible(false);
  };

  const onLogin = async () => {
    
    try {
      const url = `${API_BASE}/api/auth/login`;

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const contentType = response.headers.get('content-type') || '';

      if (!contentType.includes('application/json')) {
        const text = await response.text().catch(() => '');
        alert('Server error: invalid response' + (text ? `\n\n${text}` : ''));
        return;
      }

      const data = await response.json();

      if (response.ok) {
        alert('Welcome ' + (data.user?.name ?? ''));

        await AsyncStorage.multiSet([
          ['token', data.token ?? ''],
          ['user_id', String(data.user?.id ?? '')],
          ['name', String(data.user?.name ?? '')],
          ['email', String(data.user?.email ?? '')],
          ['role', String(data.user?.role ?? '')],
        ]);

        navigation.replace('MainApp', { screen: 'Menu' });
      } else {
        alert(data.message || 'Login failed');
      }
    } catch (err) {
      alert(
        'A network or server error occurred.' +
          (err?.message ? `\n\nDetails: ${err.message}` : '')
      );
    }
  };

  return (
    <ImageBackground
        source={LoginBg}
        style={styles.container}
        resizeMode="cover"
      >
      <KeyboardAwareScrollView
        contentContainerStyle={styles.scrollContent}
        enableOnAndroid={true}
        keyboardShouldPersistTaps="handled"
        extraScrollHeight={30}
        extraHeight={80}
        showsVerticalScrollIndicator={false}
        bounces={false}
        style={{marginTop: 30}}
      >
      <Image
        source={LoginIcon}
        style={styles.logo}
        resizeMode="contain"
      />
      <TouchableWithoutFeedback onPress={dismissKeyboard}>
          <View
            style={[
              styles.content,
              keyboardVisible && styles.contentKeyboardOpen,
            ]}
          >
            <Text style={styles.welcomeText}>Selamat Datang!</Text>

            <Text style={styles.subWelcomeText}>
              Masuk untuk melanjutkan dokumentasi kunjungan
            </Text>

            <View style={styles.formCard}>
              <Text style={styles.label}>Email</Text>
             
            <View style={styles.inputContainer}>
              <Ionicons
                  name="person-outline"
                  size={22}
                  color="#0A2E7A"
              />
              <TextInput
                style={styles.input}
                placeholder="youremail@gmail.com"
                placeholderTextColor="#9CA3AF"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                returnKeyType="next"
                onFocus={() => setKeyboardVisible(true)}
                onBlur={() => setKeyboardVisible(false)}
              />
            </View> 

              <Text style={[styles.label, { marginTop: 22, }]}>Password</Text>
              
             <View style={styles.inputContainer}>
                <Ionicons
                  name="lock-closed-outline"
                  size={22}
                  color="#0A2E7A"
                />

                <TextInput
                  style={styles.input}
                  placeholder="Masukkan password "
                  placeholderTextColor="#9CA3AF"
                  secureTextEntry={!showPassword}
                  value={password}
                  onChangeText={setPassword}
                  returnKeyType="done"
                  onFocus={() => setKeyboardVisible(true)}
                  onBlur={() => setKeyboardVisible(false)}
                  onSubmitEditing={dismissKeyboard}
                />

                <TouchableOpacity onPress={() => setShowPass(!showPassword)}>
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={22}
                    color="#0A2E7A"
                  />
                </TouchableOpacity>
              </View>

              <TouchableOpacity style={styles.buttonWrapper} onPress={onLogin}>
                <LinearGradient
                  colors={['#0A2E7A', '#063B8C']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.button}
                >
                  <Text style={styles.buttonText}>Masuk</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        
      </TouchableWithoutFeedback>
      </KeyboardAwareScrollView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  content: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 38,
    paddingTop: 260,
  },

  welcomeText: {
    fontSize: 28,
    fontWeight: '700',
    color: '#0A2E7A',
    textAlign: 'center',
    marginBottom: 6,
    flexShrink: 0,
  },

  subWelcomeText: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
    flexShrink: 0,
  },

  formCard: {
    width: '100%',
    minHeight: 265,
    flexShrink: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    paddingHorizontal: 24,
    paddingVertical: 24,
    borderWidth: 1,
    borderColor: '#DCE8F5',

    shadowColor: '#0A2E7A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 8,
  },

  label: {
    color: '#0A2E7A"',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
    flexShrink: 0,
  },

  scrollContent: {
    flexGrow: 1,
  },

  input: {
    height: 52,
    flexShrink: 0,
    borderWidth: 1,
    borderColor: '#D6E4F0',
    borderRadius: 13,
    paddingHorizontal: 16,
    fontSize: 15,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
  },

  buttonWrapper: {
    marginTop: 26,
    flexShrink: 0,
  },

  button: {
    height: 54,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },

  buttonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },

  logo: {
    position: 'absolute',
    top: 30,
    alignSelf: 'center',
    width: 230,
    height: 300,
    zIndex: 10,
  },
    inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',

    height: 56,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 14,

    paddingHorizontal: 16,
    backgroundColor: '#FFFFFF',
  },

  input: {
    flex: 1,
    fontSize: 16,
    color: '#111827',

    marginHorizontal: 12,
  },
});