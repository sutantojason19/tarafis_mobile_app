import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

const DraftInfoBox = ({ backgroundColor = '#FFFFFF' }) => {
  return (
    <View style={[
        styles.draftBox,
        { backgroundColor },
      ]}>
      <View style={styles.infoCircle}>
        <Text style={styles.infoIcon}>i</Text>
      </View>

      <View style={{ flex: 1 }}>
        <Text style={styles.draftTitle}>Form ini masih draft.</Text>
        <Text style={styles.draftText}>
          Isi field bertanda <Text style={styles.required}>(draft)</Text> untuk
          menyimpan draft.
        </Text>
      </View>
    </View>
  );
};

export default DraftInfoBox;

const styles = StyleSheet.create({
  draftBox: {
  flexDirection: 'row',
  alignItems: 'center',
  backgroundColor: '#FFFFFF',
  borderRadius: 16,
  borderWidth: 1,
  borderColor: '#D6E4FF',
  paddingVertical: 16,
  paddingHorizontal: 16,
  marginBottom: 22,
  marginHorizontal: 0,
  width: '95%',

  shadowColor: '#2563EB',
  shadowOpacity: 0.06,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 2 },
  elevation: 2,
},

  infoCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },

  infoIcon: {
    color: '#2563EB',
    fontSize: 20,
    fontWeight: '800',
  },

  draftTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F2A6B',
    marginBottom: 4,
  },

  draftText: {
    fontSize: 14,
    color: '#0F2A6B',
    lineHeight: 20,
  },

  required: {
    color: '#EF4444',
    fontWeight: '800',
  },
});