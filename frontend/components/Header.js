/**
 * Header Component
 * -----------------
 * A reusable gradient header used across multiple screens.
 *
 * Features:
 * - Displays a back arrow icon that navigates to the previous screen.
 * - Shows a large title centered vertically within a curved gradient header.
 * - Uses expo-linear-gradient for smooth UI styling.
 *
 * Props:
 * - title (string)        : Text displayed in the header.
 * - navigation (object)   : React Navigation object, used for navigating back.
 *
 * UI Notes:
 * - The header is positioned absolutely at the top and uses rounded bottom corners
 *   to match the app's visual design.
 * - The height is fixed at 32% of the screen for a bold, modern header style.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ImageBackground } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import HomeHeader from '../assets/home_header.png';
import AsyncStorage from '@react-native-async-storage/async-storage';

export default function Header({ userName, navigation, title }) {

   const handleBackPress = () => {
    if (title === "Tasks") {
      navigation.reset({
        index: 0,
        routes: [{ name: "Login" }],
      });
      return;
    }

    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate("Landing"); // fallback safety
    }
  };

  return (
    <ImageBackground
      source={HomeHeader}
      style={styles.headerContainer}
      pointerEvents="box-none"
    >
      <View style={styles.headerContent}>

        <View style={styles.titleRow}>
          <TouchableOpacity onPress={handleBackPress}>
            <FontAwesome5
              name="arrow-left"
              size={24}
              color="#fff"
            />
          </TouchableOpacity>

          <View style={styles.textContainer}>
            <Text style={styles.greeting}>
              Selamat Datang,
            </Text>

            <Text style={styles.name}>
              {userName}
            </Text>

            <Text style={styles.subtitle}>
              Pilih menu untuk memulai
            </Text>
          </View>
        </View>

      </View>
    </ImageBackground>
  );
}

/* ------------------------------------------
 * Styles
 * ------------------------------------------ */
const styles = StyleSheet.create({
  headerContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 220,                  // Large, curved header at the top
    borderBottomLeftRadius: 80,
    borderBottomRightRadius: 80,
    paddingHorizontal: 25,
    paddingBottom: 20,
    justifyContent: 'center',
    zIndex: 0,                       // Places behind other UI elements if required
    overflow: 'hidden',              // Ensures curved corners clip properly
  },

  headerContent: {
    position: 'absolute',
    top: 80,
    left: 24,
  },

  headerTitle: {
    color: 'white',
    fontSize: 28,
    fontWeight: '700',
    marginLeft: 15,                  // Space between icon and title
  },

  titleRow: {
  flexDirection: 'row',
  alignItems: 'flex-start',
},

textContainer: {
  marginLeft: 10,
},

greeting: {
  color: '#FFFFFF',
  fontSize: 20,
  fontWeight: '600',
},

name: {
  color: '#FFFFFF',
  fontSize: 34,
  fontWeight: '800',
  lineHeight: 40,
},

subtitle: {
  marginTop: 12,
  color: 'rgba(255,255,255,0.85)',
  fontSize: 16,
  fontWeight: '500',
},
});
