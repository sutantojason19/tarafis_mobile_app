/**
 * FilterScreen
 * --------------------------------------------------
 * Full-screen filter UI for filtering form records.
 *
 * Features:
 * - Multi-select form type filters (pill/chip UI)
 * - Date range filtering (start date / end date)
 * - Clear all / clear per section
 * - Apply filters and return values to previous screen
 *
 * Expected route params:
 * - initialFilters: {
 *     formTypes: string[],
 *     dateFrom: Date | null,
 *     dateTo: Date | null
 *   }
 * - onApply: (filters) => void
 *
 * Notes:
 * - Uses @react-native-community/datetimepicker for native date selection
 * - Filter state is fully controlled and serializable
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ImageBackground,
  StatusBar,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Dimensions } from 'react-native';

import filterHeaderBg from '../assets/filter_header_2.png';
import filterInfoCardBg from '../assets/info_card_filter.png';

const WIDTH = Dimensions.get('window').width;

/* ------------------------------------------------------------------
 * Constants
 * ------------------------------------------------------------------ */

const FORM_TYPES = [
  { key: 'technician_service', label: 'Tech Service', color: '#22C55E', icon:'person-outline' },
  { key: 'technician_activity', label: 'Tech Activity', color: '#3B82F6', icon: 'clipboard-outline' },
  { key: 'non-faskes', label: 'Non-Faskes', color: '#7C3AED', icon: 'document-outline' },
  { key: 'faskes', label: 'Faskes', color: '#FCA5A5', icon: 'business-outline'},
];

/* ------------------------------------------------------------------
 * Presentational Components
 * ------------------------------------------------------------------ */

const FilterPill = ({ label, selected, icon, onPress }) => (
  <TouchableOpacity
    onPress={onPress}
    activeOpacity={0.85}
    style={[
      styles.pill,
      selected && styles.pillSelected,
    ]}
  >
    <View style={styles.pillLeft}>
      <View style={[
        styles.pillIconBox,
        selected && styles.pillIconBoxSelected,
      ]}>
        <Ionicons
          name={icon}
          size={24}
          color={selected ? '#2563EB' : '#94A3B8'}
        />
      </View>

      <Text style={styles.pillText} numberOfLines={2}>
        {label}
      </Text>
    </View>

    <Ionicons
      name={selected ? 'checkmark-circle' : 'ellipse-outline'}
      size={28}
      color={selected ? '#2563EB' : '#CBD5E1'}
    />
  </TouchableOpacity>
);

/* ------------------------------------------------------------------
 * Main Screen Component
 * ------------------------------------------------------------------ */

export default function FilterScreen({ navigation, route }) {
  const initialFilters = route?.params?.initialFilters || {
    formTypes: [],
    dateFrom: null,
    dateTo: null,
  };

  const [filters, setFilters] = useState(initialFilters);
  const [openPicker, setOpenPicker] = useState(null);
  const [tempDate, setTempDate] = useState(null);

  const cancelPicker = () => {
    setOpenPicker(null);
    setTempDate(null);
  };

  const clearAll = () => {
    setFilters({
      formTypes: [],
      dateFrom: null,
      dateTo: null,
    });
  };

  const applyFilters = () => {
    route.params?.onApply?.(filters);
    navigation.goBack();
  };

  const onDateChange = (_event, selectedDate) => {
    if (!selectedDate) return;
    setTempDate(selectedDate);
  };

  const confirmPicker = () => {
    if (!tempDate) return;

    setFilters(prev => ({
      ...prev,
      [openPicker === 'from' ? 'dateFrom' : 'dateTo']: tempDate,
    }));

    setTempDate(null);
    setOpenPicker(null);
  };

  const toggleFormType = (key) => {
    setFilters(prev => ({
      ...prev,
      formTypes: prev.formTypes.includes(key)
        ? prev.formTypes.filter(t => t !== key)
        : [...prev.formTypes, key],
    }));
  };

  return (
    <View style={styles.screen}>
      <StatusBar
        translucent
        backgroundColor="transparent"
        barStyle="dark-content"
      />

      <ImageBackground
        source={filterHeaderBg}
        style={styles.header}
        imageStyle={styles.headerImage}
        resizeMode="cover"
      >
        <SafeAreaView edges={['top']} style={styles.headerSafeArea}>
          <View style={styles.headerControls}>
            <View style={styles.sideContainer}>
              <TouchableOpacity
                style={styles.backButton}
                onPress={() => navigation.goBack()}
              >
                <Ionicons name="chevron-back" size={30} color="#547FF0" />
              </TouchableOpacity>
            </View>

            <View style={styles.centerContainer}>
              <Text style={styles.headerTitle}>Filters</Text>
            </View>

            <View style={[styles.sideContainer, { alignItems: 'flex-end' }]}>
              <TouchableOpacity style={styles.clearButton} onPress={clearAll}>
                <Ionicons name="trash-outline" size={20} color="#2563EB" />
                <Text style={styles.clearText}>Clear</Text>
              </TouchableOpacity>
            </View>
          </View>
        </SafeAreaView>
      </ImageBackground>

      <View style={styles.container}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.section}>
            
            <View style={styles.sectionHeader}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionIcon}>
                  <Ionicons
                    name="information-circle-outline"
                    size={26}
                    color="white"
                  />
                </View>
                <Text style={styles.sectionTitle}>
                  Form Types
                </Text>
              </View>
            
              <TouchableOpacity
                onPress={() =>
                  setFilters(prev => ({ ...prev, formTypes: [] }))
                }
              >
                <Text style={styles.sectionClear}>Clear</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.pillContainer}>
              {FORM_TYPES.map(ft => (
                <FilterPill
                  key={ft.key}
                  label={ft.label}
                  color={ft.color}
                  selected={filters.formTypes.includes(ft.key)}
                  onPress={() => toggleFormType(ft.key)}
                  icon={ft.icon}
                />
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHeader}>

              <View style={[styles.sectionHeader, {marginTop: 15}]}>
                <View style={styles.sectionIcon}>
                  <Ionicons
                    name="calendar-clear-outline"
                    size={26}
                    color="white"
                  />
                </View>
                <Text style={styles.sectionTitle}>
                  Date Range
                </Text>
              </View>

              <TouchableOpacity
                onPress={() =>
                  setFilters(prev => ({ ...prev, dateFrom: null, dateTo: null }))
                }
              >
                <Text style={styles.sectionClear}>Clear</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.dateInput}
              onPress={() => {
                setTempDate(filters.dateFrom || new Date());
                setOpenPicker('from');
              }}
            >
              <View>
                {filters.dateFrom ? <Text style={{fontSize: 16}}>{filters.dateFrom.toDateString()}</Text> :
                <>
                  <Text style={{fontSize: 12, marginBottom: 5}}>
                      {'Start date'}
                  </Text>
                  <Text style={{fontWeight:'200'}}>
                      {'Pilih tanggal mulai'}
                  </Text>
                  </>
                }
              </View>

              <Ionicons
                  name="calendar"
                  size={26}
                  color="#3B82F6"
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.dateInput}
              onPress={() => {
                setTempDate(filters.dateTo || new Date());
                setOpenPicker('to');
              }}
            >
              <View>
                {filters.dateTo ? 
                <Text style={{fontSize: 16}}>{filters.dateTo.toDateString()}</Text>:
                <>
                <Text style={{fontSize: 12, marginBottom: 5}}>
                    {'End date'}
                </Text>
                <Text style={{fontWeight:'200'}}>
                  {'Pilih tanggal selesai'}
                </Text>
                </>} 
              </View>
              <Ionicons
                  name="calendar"
                  size={26}
                  color="#3B82F6"
              />
            </TouchableOpacity>
          </View>

          <ImageBackground
          source={filterInfoCardBg}
          style={styles.infoCard}
          imageStyle={styles.infoCardImage}
          resizeMode="cover"
        >
          <View style={styles.cardContent}>
            <Ionicons
              name="information-circle-outline"
              size={36}
              color="#2563EB"
            />

            <View style={styles.textContainer}>
              <Text style={styles.title}>
                Filter data dengan mudah
              </Text>

              <Text style={styles.description}>
                Pilih kriteria untuk menemukan
                form yang Anda butuhkan.
              </Text>
            </View>
          </View>
        </ImageBackground>
        </ScrollView>

        {!openPicker && (
          <View style={styles.footer}>
            <TouchableOpacity style={styles.applyButton} onPress={applyFilters}>
              <Ionicons
                name="funnel-outline"
                size={22}
                color="white"
                style={styles.filterIcon}
              />
              <Text style={styles.applyText}>Show Results</Text>
            </TouchableOpacity>
          </View>
        )}

        {openPicker && (
          <View style={styles.pickerOverlay}>
            <View style={styles.pickerContainer}>
              <View style={styles.pickerHeader}>
                <TouchableOpacity onPress={cancelPicker}>
                  <Text style={styles.pickerCancel}>Cancel</Text>
                </TouchableOpacity>

                <Text style={styles.pickerTitle}>
                  {openPicker === 'from' ? 'Start Date' : 'End Date'}
                </Text>

                <TouchableOpacity onPress={confirmPicker}>
                  <Text style={styles.pickerDone}>Done</Text>
                </TouchableOpacity>
              </View>

              <DateTimePicker
                value={tempDate || new Date()}
                mode="date"
                display="spinner"
                onChange={onDateChange}
              />
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------
 * Styles
 * ------------------------------------------------------------------ */

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },

  container: {
    flex: 1,
    backgroundColor: '#fff',
  },

  content: {
    padding: 16,
    paddingBottom: 120,
  },

 sectionHeader: {
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'center',   // Important
  marginBottom: 12,
},

sectionInfo: {
  flexDirection: 'row',
  alignItems: 'center',
  backgroundColor: 'red',

},

sectionIcon: {
  width: 44,
  height: 44,
  borderRadius: 12,
  backgroundColor: '#3B82F6',
  justifyContent: 'center',
  alignItems: 'center',
  marginRight: 15,
},

sectionTitle: {
  fontSize: 18,
  fontWeight: '700',
  color: 'black',
  marginTop: 5,
},

sectionClear: {
  color: '#3B82F6',
  fontWeight: '600',
  fontSize: 16,
},

 pillContainer: {
  flexDirection: 'row',
  flexWrap: 'wrap',
  justifyContent: 'space-between',
},

pill: {
  width: '49%',
  height: 72,
  borderRadius: 16,
  backgroundColor: '#FFFFFF',
  borderWidth: 1,
  borderColor: '#E2E8F0',
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  paddingHorizontal: 16,
  marginBottom: 14,
  shadowColor: '#000',
  shadowOpacity: 0.08,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 4 },
  elevation: 3,
},

pillSelected: {
  backgroundColor: '#EFF6FF',
  borderColor: '#BFDBFE',
},

pillLeft: {
  flexDirection: 'row',
  alignItems: 'center',
  flexShrink: 1,
},

pillIconBox: {
  width: 40,
  height: 40,
  borderRadius: 12,
  backgroundColor: '#F1F5F9',
  justifyContent: 'center',
  alignItems: 'center',
  marginRight: 14,
},

pillIconBoxSelected: {
  backgroundColor: '#DBEAFE',
},

pillText: {
  fontSize: 14,
  fontWeight: '700',
  color: '#001B5E',
  flex: 1,
},

  dateInput: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between'
  },

  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 16,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderColor: '#E5E7EB',
  },

 applyButton: {
  backgroundColor: '#3B82F6',
  paddingVertical: 16,
  borderRadius: 20,
  justifyContent: 'center',
  alignItems: 'center',
  position: 'relative',
  flexDirection: 'row'
},

filterIcon: {
  position: 'absolute',
  left: 20,
},

applyText: {
  color: '#fff',
  fontSize: 18,
  fontWeight: '700',
},


pickerOverlay: {
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  backgroundColor: 'rgba(0,0,0,0.3)',
  justifyContent: 'center',
  alignItems: 'center',
  zIndex: 1000,
},

pickerContainer: {
  backgroundColor: '#fff',
  borderRadius: 16,
  paddingVertical: 12,
  paddingHorizontal: 8,
  width: '90%',
  maxWidth: 360,
},

pickerHeader: {
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'center',
  paddingHorizontal: 12,
  paddingBottom: 8,
  borderBottomWidth: 1,
  borderColor: '#E5E7EB',
},

pickerCancel: {
  color: '#6B7280',
  fontSize: 16,
  fontWeight: '600',
},

pickerDone: {
  color: '#3B82F6',
  fontSize: 16,
  fontWeight: '700',
},

pickerTitle: {
  fontSize: 15,
  fontWeight: '600',
  color: '#111827',
},

header: {
  width: WIDTH,
  height: WIDTH/ 2 + 50,
},

headerImage: {
  width: '100%',
  height: '100%',
},

headerSafeArea: {
  flex: 1,
},

headerControls: {
  flexDirection: 'row',
  alignItems: 'center',
  paddingHorizontal: 24,
  paddingTop: 0,
  paddingBottom: 0,
},

sideContainer: {
  flex: 1,
},

centerContainer: {
  flex: 1,
  alignItems: 'center',
},

headerTitle: {
  fontSize: 28,
  fontWeight: '700',
  color: '#0F172A',
},

backButton: {
  width: 52,
  height: 52,
  borderRadius: 10,
  backgroundColor: '#FFFFFF',
  alignItems: 'center',
  justifyContent: 'center',
},

clearButton: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  paddingVertical: 10,
  paddingHorizontal: 10,
  borderRadius: 10,
  backgroundColor: '#FFFFFF',
  borderWidth: 1.5,
  borderColor: '#93C5FD',
  gap: 8,
},

clearText: {
  color: '#2563EB',
  fontSize: 16,
  fontWeight: '700',
},

backText: {
  fontSize: 20,
},

infoCard: {
  width: '100%',
  height: 140,
  overflow: 'hidden',
},

infoCardImage: {
  borderRadius: 24,
},

infoContent: {
  flex: 1,
  flexDirection: 'row',
  alignItems: 'center',
  paddingHorizontal: 24,
},

cardContent: {
  flexDirection: 'row',
  alignItems: 'flex-start',
  paddingHorizontal: 24,
  paddingTop: 24,
  paddingBottom: 25,
},

textContainer: {
  flex: 1,
  marginLeft: 14,
  paddingRight: 65,
},

title: {
  fontSize: 16,
  fontWeight: '700',
  color: '#0F172A',
  lineHeight: 22,
  marginBottom: 6,
},

description: {
  fontSize: 14,
  lineHeight: 20,
  color: '#475569',
},
});
