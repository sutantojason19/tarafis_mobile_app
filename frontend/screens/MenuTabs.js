import { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  ScrollView,
  RefreshControl,
  Alert,
  ActivityIndicator,
  Image,
  ImageBackground
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons, FontAwesome5 } from '@expo/vector-icons';
import Header from '../components/Header';
import TaskCard from '../components/TaskCard';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import API_BASE from '../config/api';

import * as XLSX from 'xlsx';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

import HomeBg from '../assets/homescreen-bg-2.png'
import { Ionicons } from '@expo/vector-icons';
import HospitalIcon from '../assets/hospital_icon.png';
import BriefCaseIcon from '../assets/briefcase_icon.png';
import TechActivityIcon from '../assets/tech_activity_icon.png';
import TechServiceIcon from '../assets/tech_service_icon.png';




/* ------------------------------------------------------------------
 * Layout constants
 * ------------------------------------------------------------------ */
const { width } = Dimensions.get('window');
const COLUMN_WIDTH = width * 0.42;

const FORM_TYPE_COLORS = {
  technician_service: '#22C55E',
  technician_activity: '#3B82F6',
  sales_healthcare: '#FCA5A5',
  sales_non_healthcare: '#7C3AED',
};

const formatCustomerContacts = (value) => {
  if (!value) return '';

  try {
    const contacts = typeof value === 'string'
      ? JSON.parse(value)
      : value;

    if (!Array.isArray(contacts)) return String(value);

    return contacts
      .map((contact, index) => {
        const nama = contact.nama || '-';
        const jabatan = contact.jabatan || '-';
        return `${index + 1}. ${nama} - ${jabatan}`;
      })
      .join('\n');
  } catch {
    return String(value);
  }
};

/**
 * Determines card color based on visit_type + sales_category
 */
const getFormColor = (item) => {
  // console.log('in form_color')
  if (item.visit_type === 'technician_service') {
    return FORM_TYPE_COLORS.technician_service;
  }

  if (item.visit_type === 'technician_activity') {
    return FORM_TYPE_COLORS.technician_activity;
  }

  if (item.visit_type === 'sales') {
    return item.sales_category === 'healthcare'
      ? FORM_TYPE_COLORS.sales_healthcare
      : FORM_TYPE_COLORS.sales_non_healthcare;
  }

  return '#6B7280';
};

/**
 * Determines icon based on visit_type + sales_category
 */
const getIconName = (item) => {
  if (item.visit_type === 'technician_service') {
    return 'tools';
  }

  if (item.visit_type === 'technician_activity') {
    return 'chalkboard-teacher';
  }

  if (item.visit_type === 'sales') {
    return item.sales_category === 'healthcare'
      ? 'hospital'
      : 'briefcase';
  }

  return 'file-alt';
};

/**
 * Determines card title based on visit_type + sales_category
 */
const getCardTitle = (item) => {
  if (item.visit_type === 'technician_service') {
    return 'Technician Service';
  }

  if (item.visit_type === 'technician_activity') {
    return 'Technician Activity';
  }

  if (item.visit_type === 'sales') {
    return item.sales_category === 'healthcare'
      ? 'Sales Visit Customer'
      : 'Sales Visit Non Faskes';
  }

  return 'Form';
};

const formatAnyDate = (d) => {
  if (!d && d !== 0) return null;
  if (d instanceof Date) return d.toISOString().slice(0, 10);

  const s = String(d).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return s.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}\s/.test(s)) return s.slice(0, 10);

  const p = Date.parse(s);
  if (!Number.isNaN(p)) return new Date(p).toISOString().slice(0, 10);
  return null;
};

const formatAnyTime = d => {
  if (!d) return null;

  const date = new Date(d);

  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  });
};
/** -------------------------------------------------------------
 * Remove duplicates by form_type+id
 * ------------------------------------------------------------- */
const dedupeById = (arr) => {
  const map = new Map();
  arr.forEach(item => {
    const key = `${item.visit_type}-${item.id}`;
    if (!map.has(key)) map.set(key, item);
  });
  return Array.from(map.values());
};

/* ------------------------------------------------------------------
 * Component
 * ------------------------------------------------------------------ */
export default function MenuTabs({ navigation }) {
  const [formList, setFormList] = useState([]);
  const [filteredFormList, setFilteredFormList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false); 
  const [userName, setUserName] = useState('');       
  
  const [filters, setFilters] = useState({
    formTypes: [],
    dateFrom: null,
    dateTo: null,
  });

  const [position, setPosition] = useState(null);

  useEffect(() => {
    const loadPosition = async () => {
      try {
        const storedPosition = await AsyncStorage.getItem('role');
        const storedUsername = await AsyncStorage.getItem('name')
        if (storedPosition) setPosition(storedPosition);
        if (storedUsername) setUserName(storedUsername)
      } catch (e) {
        console.error('Failed to load position', e);
      }
    };
    loadPosition();
  }, []);

  const ensureArray = (v) => (Array.isArray(v) ? v : v ? [v] : []);

  const prettifyHeader = (key) => {
    return key
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (char) => char.toUpperCase());
  };

  const convertHeaders = (rows) => {
    return rows.map((row) => {
      const formatted = {};

      Object.keys(row).forEach((key) => {
        formatted[prettifyHeader(key)] = row[key];
      });

      return formatted;
    });
  };

  const buildPhotoOpenUrl = (s3Key) => {
    if (!s3Key) return null;

    return `${API_BASE}/api/uploads/image/open?key=${encodeURIComponent(s3Key)}`;
  };

  const countPhotosByType = (photos = []) => {
    const counts = {};

    for (const photo of photos) {
      const type = photo.photo_type || 'unknown';
      counts[type] = (counts[type] || 0) + 1;
    }

    return counts;
  };

  const removePhotosAndAddSummary = (rows = []) => {
    return rows.map((row) => {
      const { photos = [], ...rest } = row;

      const counts = countPhotosByType(photos);

      return {
        ...rest,
        photo_count: photos.length,
        photo_summary: Object.keys(counts).length
          ? Object.entries(counts)
              .map(([type, count]) => `${type}: ${count}`)
              .join(', ')
          : '-',
      };
    });
  };

const buildGlobalPhotoRows = (exportData) => {
  const allForms = [
    ...exportData.sales,
    ...exportData.technicianActivities,
    ...exportData.technicianServices,
  ];

  const photoRows = [];

  for (const form of allForms) {
    const photos = form.photos || [];
    const photoTypeCounts = {};

    for (const photo of photos) {
      const photoType = photo.photo_type || 'unknown';

      photoTypeCounts[photoType] = (photoTypeCounts[photoType] || 0) + 1;

      const openUrl = buildPhotoOpenUrl(photo.s3_key);

      photoRows.push({
        visit_id: form.id,
        visit_type: form.visit_type,
        visited_at: form.visited_at,
        photo_type: photoType,
        photo_no: photoTypeCounts[photoType],
        open_photo: openUrl ? `Open Photo ${photoTypeCounts[photoType]}` : '-',
        s3_key: photo.s3_key || '-',
        original_name: photo.original_name || '-',
        mime_type: photo.mime_type || '-',
        file_size: photo.file_size || '-',
        Hyperlink: openUrl,
      });
    }
  }
    return photoRows;
  };

  const exportFilteredData = async () => {
    try {
      setSaving(true);

      const token = await AsyncStorage.getItem('token');

      if (!token) {
        throw new Error('Missing token. Please login again.');
      }

      const params = {};

      if (filters.dateFrom) {
        params.startDate = formatAnyDate(filters.dateFrom);
      }

      if (filters.dateTo) {
        params.endDate = formatAnyDate(filters.dateTo);
      }

      if (filters.formTypes?.length > 0) {
        params.formTypes = filters.formTypes.join(',');
      }

      // console.log('EXPORT PARAMS:' , params)

      const response = await axios.get(`${API_BASE}/api/visits/export`, {
        params,
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const exportData = {
        sales: response.data?.sales || [],
        technicianActivities: response.data?.technicianActivities || [],
        technicianServices: response.data?.technicianServices || [],
      };

      const totalRecords =
        exportData.sales.length +
        exportData.technicianActivities.length +
        exportData.technicianServices.length;

      if (totalRecords === 0) {
        Alert.alert('Export Data', 'No data found to export.');
        return null;
      }

      const workbook = XLSX.utils.book_new();

      const formattedSales = removePhotosAndAddSummary(exportData.sales).map((item) => ({
        ...item,
        customer_contacts: formatCustomerContacts(item.customer_contacts),
      }));

      const formattedActivities = removePhotosAndAddSummary(
        exportData.technicianActivities
      );

      const formattedServices = removePhotosAndAddSummary(
        exportData.technicianServices
      );

      const photoRows = buildGlobalPhotoRows(exportData);

      const salesRows = convertHeaders(formattedSales);
      const activityRows = convertHeaders(formattedActivities);
      const serviceRows = convertHeaders(formattedServices);

      if (salesRows.length > 0) {
        const salesSheet = XLSX.utils.json_to_sheet(salesRows);
        XLSX.utils.book_append_sheet(workbook, salesSheet, 'Sales');
      }

      if (activityRows.length > 0) {
        const activitySheet = XLSX.utils.json_to_sheet(activityRows);
        XLSX.utils.book_append_sheet(workbook, activitySheet, 'Technician Activities');
      }

      if (serviceRows.length > 0) {
        const serviceSheet = XLSX.utils.json_to_sheet(serviceRows);
        XLSX.utils.book_append_sheet(workbook, serviceSheet, 'Technician Services');
      }

      if (photoRows.length > 0) {
        const visiblePhotoRows = photoRows.map((row) => ({
          visit_id: row.visit_id,
          visit_type: row.visit_type,
          visited_at: row.visited_at,
          photo_type: row.photo_type,
          photo_no: row.photo_no,
          open_photo: row.open_photo,
          s3_key: row.s3_key,
          original_name: row.original_name,
          mime_type: row.mime_type,
          file_size: row.file_size,
        }));

        const photoSheet = XLSX.utils.json_to_sheet(visiblePhotoRows);

        photoRows.forEach((row, index) => {
          if (!row.Hyperlink) return;

          const excelRow = index + 2;
          const cellAddress = `F${excelRow}`; // open_photo column

          photoSheet[cellAddress] = {
            t: 's',
            v: row.open_photo,
            l: {
              Target: row.Hyperlink,
              Tooltip: row.Hyperlink,
            },
          };
        });

        photoSheet['!cols'] = [
          { wch: 12 },
          { wch: 25 },
          { wch: 25 },
          { wch: 25 },
          { wch: 10 },
          { wch: 20 },
          { wch: 100 },
          { wch: 40 },
          { wch: 15 },
          { wch: 15 },
        ];

        XLSX.utils.book_append_sheet(workbook, photoSheet, 'Photos');
      }

      const excelBase64 = XLSX.write(workbook, {
        type: 'base64',
        bookType: 'xlsx',
      });

      const fileName = `visits-export-${Date.now()}.xlsx`;
      const fileUri = FileSystem.documentDirectory + fileName;

      await FileSystem.writeAsStringAsync(fileUri, excelBase64, {
        encoding: FileSystem.EncodingType.Base64,
      });

      await Sharing.shareAsync(fileUri, {
        mimeType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        dialogTitle: 'Export Visits Excel',
        UTI: 'com.microsoft.excel.xlsx',
      });

      Alert.alert(
        'Export Success',
        `Exported ${totalRecords} records.\n\nSales: ${exportData.sales.length}\nTechnician Activities: ${exportData.technicianActivities.length}\nTechnician Services: ${exportData.technicianServices.length}`
      );

      return exportData;
    } catch (error) {
      console.error(
        'exportFilteredData error:',
        error?.response?.data || error.message
      );

      Alert.alert(
        'Export Failed',
        error?.response?.data?.message ||
          error.message ||
          'Failed to export data'
      );

      return null;

    } finally {
      setSaving(false);
    }
  };

  const applyClientFilters = () => {
    let result = [...formList];

    // FORM TYPE FILTERS
    if (filters.formTypes.length > 0) {
      result = result.filter(item => {
        // technician service
        if (
          filters.formTypes.includes('technician_service') &&
          item.visit_type === 'technician_service'
        ) {
          return true;
        }

        // technician activity
        if (
          filters.formTypes.includes('technician_activity') &&
          item.visit_type === 'technician_activity'
        ) {
          return true;
        }

        // faskes
        if (
          filters.formTypes.includes('faskes') &&
          item.visit_type === 'sales' &&
          item.sales_category === 'healthcare'
        ) {
          return true;
        }

        // non-faskes
        if (
          filters.formTypes.includes('non-faskes') &&
          item.visit_type === 'sales' &&
          item.sales_category === 'non_healthcare'
        ) {
          return true;
        }

        return false;
      });
    }

    // DATE FILTERS
    if (filters.dateFrom || filters.dateTo) {
      const from = filters.dateFrom
        ? new Date(filters.dateFrom).setHours(0, 0, 0, 0)
        : null;

      const to = filters.dateTo
        ? new Date(filters.dateTo).setHours(23, 59, 59, 999)
        : null;

      result = result.filter(item => {
        const rawDate =
          item.visited_at ||
          item.created_at;

        const normalized = formatAnyDate(rawDate);
        if (!normalized) return false;

        const itemTime = new Date(normalized).getTime();

        if (from && itemTime < from) return false;
        if (to && itemTime > to) return false;

        return true;
      });
    }

    setFilteredFormList(result);
  };

  useEffect(() => {
    applyClientFilters();
  }, [filters, formList]);

  const getAllForms = async (userId, role) => {
    const url = `${API_BASE}/api/visits/`;
    const token = await AsyncStorage.getItem('token');

    const params = {};
    const checkRole = await AsyncStorage.getItem('role');
    // console.log(checkRole);


    if (checkRole !== 'admin') {
      params.user_id = userId;
    }

    params.role = checkRole

    const resp = await axios.get(url, {
      params,
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    return {
      visits: ensureArray(resp.data),
    };
  };

  const viewClick = async (editData, canEdit = false) => {
      try {
      const baseUrl = API_BASE;
      const token = await AsyncStorage.getItem('token');
      
      const endpointMap = {
        sales: 'sales',
        technician_activity: 'activity',
        technician_service: 'service',
      };

      const endpoint = endpointMap[editData.visit_type];

      if (!endpoint) {
        throw new Error(`Unknown visit_type: ${editData.visit_type}`);
      }

      const url = `${baseUrl}/api/visits/${endpoint}/${editData.id}`;

      const response = await axios.get(url, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const mergedData = {
        ...editData,
        ...response.data,
      };

      navigation.navigate('CardInfo', { data: mergedData, canEdit });

    } catch (error) {
      console.error('editClick error:', error?.response?.data || error.message);
    }
  }

  const editClick = async (editData, canEdit = false, formName) => {

    let formNav = ''

    if (formName === 'Technician Service'){

      formNav = 'Form4'

    } else if (formName === 'Technician Activity') {

      formNav = 'Form3'

    } else if (formName === 'Sales Visit Customer') {

      formNav = 'Form1'

    } else {

      formNav = 'Form2'
    }

     navigation.navigate(formNav, {
        isEdit: true,
        visitId: editData.id,
        visitType: editData.visit_type,
        isDraft: editData.is_draft,
        visitData: editData
     });
  };

  const handleDeleteVisit = async (visit) => {
    try {
      const token = await AsyncStorage.getItem("token");
      const baseUrl = API_BASE;

      const response = await fetch(`${baseUrl}/api/visits/${visit.id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });

      let data = null;
      const text = await response.text();

      if (text) {
        data = JSON.parse(text);
      }

      if (!response.ok) {
        throw new Error(data?.message || "Failed to delete visit");
      }

      setFilteredFormList((prev) =>
        prev.filter((item) => Number(item.id) !== Number(visit.id))
      );

      Alert.alert("Success", data?.message || "Visit deleted successfully");
    } catch (err) {
      console.error("handleDeleteVisit failed:", err);
      Alert.alert("Error", err.message || "Failed to delete visit");
    }
  };

  const load = async () => {
    try {
      setLoading(true);

      const userIdStr = await AsyncStorage.getItem('user_id');
      if (!userIdStr) throw new Error('Missing user_id. Please login again.');

      const { visits } = await getAllForms(userIdStr);

      const merged = (visits || []).filter(Boolean);
      const deduped = dedupeById(merged);

      setFormList(deduped);
      setFilteredFormList(deduped);

    } catch (err) {
      Alert.alert('Error', err?.message || 'Failed to load forms');
      setFormList([]);
      setFilteredFormList([]); // keep these consistent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const draftItems = filteredFormList.filter(i => Number(i.is_draft) === 1);
  const submittedItems = filteredFormList.filter(i => Number(i.is_draft) === 0);
  
  const latestDrafts = draftItems.slice(0, 3);
  const latestSubmitted = submittedItems.slice(0, 3);
  
  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const renderEmpty = () => {
    if (loading) return <ActivityIndicator style={{ marginTop: 20 }} />;
    return <Text style={{ marginTop: 12, color: '#6B7280' }}>No tasks created yet.</Text>;
  };

  if (!position) {
    return (
      <View style={styles.container}>
        <ActivityIndicator style={{ marginTop: 40 }} />
      </View>
    );
  }
  
  /* ------------------------------------------------------------------
   * Render
   * ------------------------------------------------------------------ */
  return (
  <View style={styles.container}>
    
     <ImageBackground
        source={HomeBg}
        style={styles.homeBodyBg}
        imageStyle={styles.homeBodyBgImage}
        resizeMode="cover"
      >

     <ScrollView
      style={styles.homeScroll}
      contentContainerStyle={styles.homeScrollContent}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >

      <View style={styles.header2}>
        <View style={styles.headerAccent} />
        <Text style={styles.headerTitle}> Create Tasks</Text>
      </View>


      {/* TOP BUTTONS */}
      <View style={styles.row}>

        <View style={styles.column}>
          {(position?.toLowerCase() === 'sales' || position?.toLowerCase() === 'admin') && ( 
            <TouchableOpacity onPress={() => navigation.navigate('Form1')} style={[styles.card, styles.largeCard, { backgroundColor: '#FCA5A5' }]}>
                <Image
                    source={HospitalIcon}
                    style={{ width: 72, height: 72 }}
                  />
                <Text style={styles.cardTitle}>Sales Visit Customer</Text>
            </TouchableOpacity>
           )}

          {(position?.toLowerCase() === 'technician' || position?.toLowerCase() === 'admin') && (
            <TouchableOpacity onPress={() => navigation.navigate('Form3')}>
              <LinearGradient colors={['#60A5FA', '#3B82F6']} style={[styles.card, styles.largeCard]}>
                 <Image
                    source={TechActivityIcon}
                    style={{ width: 72, height: 72 }}
                  />
                <Text style={styles.cardTitle}>Technician Activity</Text>
              </LinearGradient>
            </TouchableOpacity>
          )}

          {/* {(position?.toLowerCase() === 'technician' || position?.toLowerCase() === 'admin') && (
            <TouchableOpacity onPress={() => navigation.navigate('Form5')}>
              <View style={[styles.card, styles.largeCard, { backgroundColor: '#F59E0B' }]}>
                <FontAwesome5 name="exclamation-triangle" size={38} color="#fff" />
                <Text style={styles.cardTitle}>Technician Complaint</Text>
              </View>
            </TouchableOpacity>
          )} */}
        </View>

        <View style={styles.column}>
          {(position?.toLowerCase() === 'sales' || position?.toLowerCase() === 'admin') && (
            <TouchableOpacity onPress={() => navigation.navigate('Form2')}>
              <LinearGradient colors={['#A78BFA', '#7C3AED']} style={[styles.card, styles.largeCard]}>
                 <Image
                    source={BriefCaseIcon}
                    style={{ width: 72, height: 72 }}
                  />
                <Text style={styles.cardTitle}>Sales Visit Non Faskes</Text>
              </LinearGradient>
            </TouchableOpacity>
          )}

          {(position?.toLowerCase() === 'technician' || position?.toLowerCase() === 'admin') && (
            <TouchableOpacity onPress={() => navigation.navigate('Form4')}>
              <View style={[styles.card, styles.largeCard, { backgroundColor: '#86EFAC' }]}>
                 <Image
                    source={TechServiceIcon}
                    style={{ width: 72, height: 72 }}
                  />
                <Text style={styles.cardTitle}>Technician Service In House</Text>
              </View>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* DRAFTS */}
      <View style={styles.header}>
        <View style={styles.leftSection}>
          <View style={styles.headerAccent} />
          <Text style={styles.headerTitle}>Drafts</Text>
        </View>

        <TouchableOpacity onPress={() =>
          navigation.navigate('FormList', 
          {
            headerTitle: 'Draft',
            formList: draftItems
          })
        }>
          <View style={styles.seeAllContainer}>
            <Text style={styles.seeAllText}>See all drafts</Text>
            <Ionicons
              name="chevron-forward"
              size={18}
              color="#2563EB"
            />
          </View>
        </TouchableOpacity>
      </View>

      {draftItems.length === 0 && renderEmpty()}
      {latestDrafts.map(item => (
        <View key={`${item.visit_type}-${item.id}`} style={{ marginVertical: 0 }}>
          <TaskCard
            title={getCardTitle(item)}
            iconName={getIconName(item)}
            date={formatAnyDate(item.visited_at)}
            time={formatAnyTime(item.visited_at)}
            userName={item.user_name}
            formTypeColor={getFormColor(item)}
            onEdit={() => editClick(item, true, getCardTitle(item))}
            onDelete={() => handleDeleteVisit(item)}
            editBtnTitle='Edit'
          />
        </View>
      ))}

      {/* CREATED TASKS */}
          <View style={[styles.header, {marginTop: 35}]}>
            <View style={styles.leftSection}>
              <View style={styles.headerAccent} />
              <Text style={styles.headerTitle}>Submitted Tasks</Text>
            </View>

            <TouchableOpacity
              onPress={() =>
                navigation.navigate('FormList', 
                {
                  headerTitle: 'Submitted',
                  formList: submittedItems
                })
              }
            >
              <View style={styles.seeAllContainer}>
                <Text style={styles.seeAllText}>See all</Text>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color="#2563EB"
                />
              </View>
            </TouchableOpacity>
        </View>

      {submittedItems.length === 0 && renderEmpty()}
      {latestSubmitted.map(item => (
        <View key={`${item.visit_type}-${item.id}`} style={{ marginVertical: 8 }}>
          <TaskCard
            title={getCardTitle(item)}
            iconName={getIconName(item)}
            date={formatAnyDate(item.visited_at)}
            time={formatAnyTime(item.visited_at)}
            userName={item.user_name}
            formTypeColor={getFormColor(item)}
            onEdit={() => viewClick(item, false)}
            onDelete={() => handleDeleteVisit(item)}
            editBtnTitle='View'
          />
        </View>
      ))}
        
       <TouchableOpacity
          onPress={exportFilteredData}
          style={styles.saveBtn}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'center'}}>
              <Ionicons
                name="download-outline"
                size={28}
                color="white"
                style={{ marginRight: 10 }}
              />
              <Text style={styles.saveText}>Export Data to Excel</Text>
            </View>
          )}
        </TouchableOpacity>

        </ScrollView>
      </ImageBackground>

      <Header title={'Tasks'} navigation={navigation} userName={userName}/>
  </View>
);
}

/* ------------------------------------------------------------------ *
 * Styles                                                             *
 * ------------------------------------------------------------------ */
const styles = StyleSheet.create({
    
   saveText: {color: '#fff', fontWeight: '700', fontSize: 20},

    saveBtn: {
      flex: 1,
      paddingVertical: 12,
      marginHorizontal: 8,
      borderRadius: 30,
      alignItems: 'center',
      backgroundColor: '#63bf3c',
      justifyContent: 'center',
      marginTop: 10,
      height: 55,
      flexDirection: 'row'
    },
      
   row: { flexDirection: 'row', justifyContent: 'space-between' },
   
   column: { width: COLUMN_WIDTH },
  
    card: {
      borderRadius: 20,
      paddingVertical: 25,
      paddingHorizontal: 15,
      marginBottom: 20,
      elevation: 6,
    },
  
    largeCard: {
      width: '100%',
      aspectRatio: 0.8, // taller card
    },

    smallCard: {
      width: '100%',
      aspectRatio: 4 / 3, // shorter card
    },
    cardTitle: { fontSize: 18, fontWeight: '600', color: '#fff', marginTop: 12 },
    header2: { fontSize: 20, fontWeight: 'bold', marginTop: 25 },
    
    container: {
      flex: 1,
      backgroundColor: '#F9FAFB',
    },

    homeBodyBg: {
      flex: 1,
    },

    homeBodyBgImage: {
      opacity: 1,
      resizeMode: 'cover',
    },

    homeScroll: {
      flex: 1,
    },

    homeScrollContent: {
      paddingHorizontal: 20,
      paddingTop: 250, // space for your absolute header
      paddingBottom: 40,
    },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  header2:{
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15
  },


  headerAccent: {
    width: 6,
    height: 32,
    backgroundColor: '#2563EB',
    borderRadius: 999,
    marginRight: 14,
  },

  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.5,
    marginTop: 0
  },

  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  seeAllContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  seeAllText: {
    color: '#2563EB',
    fontSize: 15,
    fontWeight: '600',
  },
});
