import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export const DetailIcon = ({ name }) => (
  <View style={styles.iconBox}>
    <Ionicons name={name} size={19} color="#fff" />
  </View>
);

const DetailSectionCard = ({
  title,
  icon,
  type = 'info',
  data = [],
  defaultOpen = true,
}) => {
  const [open, setOpen] = useState(defaultOpen);

  const toggleOpen = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen(prev => !prev);
  };

  return (
    <View style={styles.card}>
      <TouchableOpacity style={styles.header} onPress={toggleOpen}>
        <View style={styles.headerLeft}>
          {icon}
          <Text style={styles.title}>{title}</Text>
        </View>

        <Ionicons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={22}
          color="#0A3A8A"
        />
      </TouchableOpacity>

      {open && (
        <View style={styles.content}>
          {type === 'info' && <InfoTable rows={data} />}
          {type === 'photos' && <PhotoGroups groups={data} />}
          {type === 'contacts' && <ContactGroups contacts={data} />}
        </View>
      )}
    </View>
  );
};

const InfoTable = ({ rows = [] }) => {
  return (
    <View style={styles.infoTable}>
      {rows.map((row, index) => (
        <View key={`${row.label}-${index}`} style={styles.infoRow}>
          <Text style={styles.infoLabel}>{row.label}</Text>

          <View style={styles.valueContainer}>
            {Array.isArray(row.value) ? (
              row.value.length > 0 ? (
                row.value.map((item, itemIndex) => (
                  <Text key={itemIndex} style={styles.infoValue}>
                    • {item}
                  </Text>
                ))
              ) : (
                <Text style={styles.infoValue}>-</Text>
              )
            ) : (
              <Text style={styles.infoValue}>{row.value || '-'}</Text>
            )}
          </View>
        </View>
      ))}
    </View>
  );
};

const PhotoGroups = ({ groups = [] }) => {
  return (
    <View>
      {groups.map((group, index) => (
        <View key={group.title || index}>
          <Text style={styles.photoGroupTitle}>
            {group.title} ({group.photos?.length || 0})
          </Text>

          <View style={styles.photoRow}>
            {group.photos?.map((photo, photoIndex) => (
              <Image
                key={photo.id || photoIndex}
                source={{ uri: photo.uri }}
                style={styles.photo}
                resizeMode="cover"
              />
            ))}
          </View>

          {index !== groups.length - 1 && (
            <View style={styles.horizontalDivider} />
          )}
        </View>
      ))}
    </View>
  );
};

const parseContacts = value => {
  if (Array.isArray(value)) return value;

  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  return [];
};

const formatLabel = (text) => {
  if (text == null) return '-';

  return String(text)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, char => char.ToUpperCase?.() || char.toUpperCase());
};

const ContactGroups = ({ contacts }) => {
  const safeContacts = parseContacts(contacts);

  if (!safeContacts.length) {
    return <Text style={styles.infoValue}>-</Text>;
  }

  return (
    <View>
      {safeContacts.map((contact, index) => (
        <View key={index} style={styles.contactCard}>
          <Text style={styles.contactTitle}>Contact {index + 1}</Text>

          <InfoTable
            rows={[
              { label: 'Name', value: formatLabel(contact.nama) },
              { label: 'Position', value: formatLabel(contact.jabatan)},
              {
                label: 'Purpose',
                value: Array.isArray(contact.tujuan)
                ? contact.tujuan.map(formatLabel)
                : formatLabel(contact.tujuan),
              },
              { label: 'Status', value: formatLabel(contact.status) },
            ]}
          />
        </View>
      ))}
    </View>
  );
};

export default DetailSectionCard;

const styles = StyleSheet.create({
  contactCard: {
    marginBottom: 6,
  },

  contactTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#083A8C',
    marginBottom: 8,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 18,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 12,
  },

  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#083A8C',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },

  title: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#083A8C',
    letterSpacing: 0.3,
  },

  content: {
    marginTop: 18,
  },

  infoTable: {
    width: '100%',
  },

  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
  },

  infoLabel: {
    width: 135,
    fontSize: 16,
    fontWeight: '700',
    color: '#18233F',
    lineHeight: 24,
  },

  valueContainer: {
    flex: 1,
    borderLeftWidth: 1,
    borderLeftColor: '#E5EAF3',
    paddingLeft: 18,
    minHeight: 28,
  },

  infoValue: {
    fontSize: 16,
    color: '#25304B',
    lineHeight: 24,
  },

  photoGroupTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#083A8C',
    marginBottom: 12,
  },

  photoRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },

  photo: {
    width: '47%',
    height: 115,
    borderRadius: 10,
    backgroundColor: '#E5EAF2',
    overflow: 'hidden'
  },

  horizontalDivider: {
    height: 1,
    backgroundColor: '#D8E2F0',
    marginVertical: 18,
  },
});