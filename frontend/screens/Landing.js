/**
 * Landing.js
 * ----------
 * A simple welcome / splash-style screen shown when the app opens.
 *
 * Features:
 * • Displays the Tarafis branding/logo in the center of the screen.
 * • Uses a vertical gradient background for a polished look.
 * • Provides a single "Sign In" button that takes the user to the Login screen.
 *
 * Navigation:
 * • Uses `navigation.replace('Login')` to prevent returning back to the
 *   landing screen after signing in (cleans up navigation history).
 *
 * This component is intentionally minimal and acts as the entry point before authentication.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, ImageBackground } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import LandingLogo from '../assets/Logo_tagline_Tarafis.png';
import { useNavigation } from '@react-navigation/native';
import LandingBg from '../assets/home-bg-tarafis-mobile.png'

export default function Landing() {
  const navigation = useNavigation(); // Access navigation inside a functional component

  return (
    <ImageBackground
      style={styles.container}
      source={LandingBg}
      resizeMode='cover'
    >

      {/* Centered logo + title */}
      <View style={styles.centerContent}>
        {/* Welcome text */}
        <Text style={styles.title}>Selamat Datang!</Text>
        {/* Primary action button (bottom) */}
        <TouchableOpacity
          style={styles.button}
          onPress={() => navigation.replace('Login')} // Replace so user cannot go back to landing
        >
          <Text style={styles.buttonText}>Sign In</Text>
        </TouchableOpacity>
      </View>

      
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between', // space between center content and bottom button
    alignItems: 'center',
    paddingVertical: 40,
  },
  centerContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30, // adds spacing around the logo + text group
    paddingBottom: 130
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#0A2E7A',
    textAlign: 'center',
    marginTop: 10, // space between logo and title
  },
  /* Bottom sign-in button */
  button: {
    backgroundColor: '#3B82F6',
    paddingVertical: 14,
    paddingHorizontal: 60,
    borderRadius: 25,
    marginTop: 40,
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
});
