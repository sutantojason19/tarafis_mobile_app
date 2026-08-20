/**
 * FooterPagination Component
 * ---------------------------
 * Reusable footer for multi-step forms.
 *
 * Behavior:
 * - Shows Back and Next buttons before the final page.
 * - Shows Save Draft/Cancel and Submit buttons on the final page.
 * - Disables the Back button when leftDisabled is true.
 */

import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from "react-native";

const PRIMARY = "#3B82F6";
const SAVE_GREEN = "#63bf3c";

const noop = () => {};

export default function FooterPagination({
  page = 1,
  lastPage = 3,
  mode = "submit",
  leftDisabled = false,
  onLeftPress = noop,
  onRightPress = noop,
  onSubmit = noop,
  onSave = noop,
  navigation,
}) {
  const isLastPage = page === lastPage;
  const isDraftMode = mode === "draft";

  const handleSecondaryPress = () => {
    if (!isDraftMode) {
      onSave();
      return;
    }

    navigation?.navigate("Menu");
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity
        onPress={onLeftPress}
        disabled={leftDisabled}
        activeOpacity={0.8}
        style={[
          styles.backButton,
          leftDisabled && styles.disabledBack,
        ]}
      >
        <Text
          style={[
            styles.backText,
            leftDisabled && styles.disabledBackText,
          ]}
        >
          Back
        </Text>
      </TouchableOpacity>

      {!isLastPage ? (
        <TouchableOpacity
          onPress={onRightPress}
          style={styles.nextButton}
          activeOpacity={0.9}
        >
          <Text style={styles.nextText}>Next</Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.lastPageGroup}>
          <TouchableOpacity
            onPress={handleSecondaryPress}
            style={[
              styles.nextButton,
              { backgroundColor: SAVE_GREEN },
            ]}
            activeOpacity={0.9}
          >
            <Text style={styles.nextText}>
              {"Save Draft"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onSubmit}
            style={styles.nextButton}
            activeOpacity={0.9}
          >
            <Text style={styles.nextText}>
              {"Submit"}</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingBottom: 16,
  },

  backButton: {
    flex: 1,
    marginRight: 10,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#d1d5db",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },

  disabledBack: {
    opacity: 0.6,
  },

  backText: {
    color: "#111827",
    fontWeight: "600",
  },

  disabledBackText: {
    color: "#9ca3af",
  },

  nextButton: {
    flex: 1,
    marginLeft: 10,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: PRIMARY,
    justifyContent: "center",
    alignItems: "center",
  },

  nextText: {
    color: "#fff",
    fontWeight: "600",
  },

  lastPageGroup: {
    flexDirection: "row",
    flex: 2,
    gap: 8,
  },
});


