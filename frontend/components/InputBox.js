/**
 * InputBox Component
 * ------------------
 * A reusable text input field used across forms.
 *
 * Props:
 * - title (string): Label shown above the input. Automatically displays a red "*" for required fields.
 * - value (string): Current value of the text input (controlled component).
 * - onChangeText (function): Callback fired when the user types. Receives the new text value.
 * - placeholder (string): Placeholder text shown when input is empty.
 *
 * Features:
 * - Consistent styling for all app input fields.
 * - Required indicator UI included automatically.
 * - Controlled input behavior to prevent uncontrolled state issues.
 */
import React, { forwardRef } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet
} from 'react-native';

const InputBox = forwardRef(function InputBox(
  {
    title,
    value,
    onChangeText,
    placeholder,
    onEndEditing,
    multiline = false,
    numberOfLines = 1,
    onBlur,
    onFocus,
  },
  ref
) {
  return (
    <View style={styles.container}>
      <View style={styles.sectionHeader}>
        <View style={styles.accentBar} />
        <Text style={styles.sectionTitle}>
          {title}{' '}
          <Text style={{ color: 'red' }}>*</Text>
        </Text>
      </View>

      <TextInput
        ref={ref}
        style={[
          styles.input,
          multiline && { height: 120 },
        ]}
        value={value}
        onBlur={onBlur}
        onChangeText={onChangeText}
        onFocus={onFocus}
        placeholder={placeholder}
        placeholderTextColor="#9CA3AF"
        multiline={multiline}
        numberOfLines={numberOfLines}
        textAlignVertical={multiline ? 'top' : 'center'}
        onEndEditing={(e) => {
          onEndEditing?.(e);
        }}
      />
    </View>
  );
});

export default InputBox;
/* ------------------------------------------
 * Styles
 * ------------------------------------------ */
const styles = StyleSheet.create({
  container: {
    marginBottom: 20,
    marginTop: 10,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    marginTop: 16
  },

accentBar: {
  width: 5,
  height: 25,
  borderRadius: 999,
  backgroundColor: '#2563EB',
  marginRight: 14,
},

sectionTitle: {
  fontSize: 16,
  fontWeight: '700',
  color: '#0F2A6B',
},

  required: {
    color: 'red',
  },

  input: {
    borderWidth: 1.5,
    borderColor: '#3B82F6', // Consistent blue border used across the app
    borderRadius: 15,
    paddingVertical: 10,
    paddingHorizontal: 15,
    fontSize: 16,
    color: '#111827',
    backgroundColor: '#fff',
    width: '95%',
  },
});

