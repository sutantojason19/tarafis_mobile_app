import { StyleSheet, View, Text, ImageBackground, TouchableOpacity, FlatList, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ListHeader from '../assets/list_bg_header.png';
import { useState, useEffect } from 'react';
import ListBg from '../assets/form_list_bg.png'
import TaskCard from './TaskCard';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as XLSX from 'xlsx';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import axios from 'axios';
import API_BASE from '../config/api';



const FORM_TYPE_COLORS = {
  technician_service: '#22C55E',
  technician_activity: '#3B82F6',
  sales_healthcare: '#FCA5A5',
  sales_non_healthcare: '#7C3AED',
};

export default function FormList({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { headerTitle } = route.params;
  const [filters, setFilters] = useState({
      formTypes: [],
      dateFrom: null,
      dateTo: null,
  });

  const [formList, setFormList] = useState([]);
  const [filteredFormList, setFilteredFormList] = useState([]);
  const [saving, setSaving] = useState(false); 


  useEffect(() => {
     setFormList(route.params?.formList || []);
  }, []);

   useEffect(() => {
    applyClientFilters();
}, [formList, filters]);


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

const formatAnyTime = (d) => {
  // console.log(d)
  if (!d) return null;

  const s = String(d).trim();

  // console.log(d)

  if (/^\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}/.test(s)) {
    return s.split(' ')[1].slice(0, 5);
  }

  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) {
    return s.slice(11, 16);
  }

  return null;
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


const buildPhotoOpenUrl = (s3Key) => {
    if (!s3Key) return null;

    return `${API_BASE}/api/uploads/image/open?key=${encodeURIComponent(s3Key)}`;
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

      params.isDraft = headerTitle.toLowerCase() === 'draft'? 1:0

    //   console.log('EXPORT PARAMS:' , params)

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
        isEdit: 'edit',
        visitId: editData.id,
        visitType: editData.visit_type,
        isDraft: editData.is_draft,
        visitData: editData
     });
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
      // console.log('form type:', endpoint)
      // console.log('Visit Header Id: ', editData.id )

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



  return (
    <View style={styles.container}>
      <ImageBackground
        source={ListHeader}
        style={styles.header}
        resizeMode="cover"
        >
        <View style={styles.headerInner}>
            <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
                <Ionicons name="arrow-back-outline" size={26} color="white" />
            </TouchableOpacity>

            <View style={styles.headerContent}>
                <View style={styles.textGroup}>
                    <Text style={styles.title}>
                        {headerTitle} Forms
                    </Text>
                    <Text style={styles.subtitle}>
                        Saved drafts and submitted forms
                    </Text>
                </View>

                <View style={styles.actionRow}>
                    {/* search button */}
                    <TouchableOpacity style={styles.actionButton} onPress={exportFilteredData}>
                        <Ionicons name="search-outline" size={20} color="white" />
                        <Text style={styles.actionText}>Export Data</Text>
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.actionButton} 
                        onPress={() =>
                            navigation.navigate('FilterScreen', {
                            initialFilters: filters,
                            onApply: (newFilters) => setFilters(newFilters),
                        })
                    }>
                         <Ionicons name="options-outline" size={20} color="white" />
                        <Text style={styles.actionText}>Filter</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </View>
    </ImageBackground>
    

    <ImageBackground source={ListBg} resizeMode="cover" style={styles.listBackground}>
        <FlatList
            data={filteredFormList}
            keyExtractor={(item) => `${item.visit_type}-${item.id}`}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => (
            <View style={styles.cardWrapper}>
                <TaskCard
                    title={getCardTitle(item)}
                    iconName={getIconName(item)}
                    date={formatAnyDate(item.visited_at)}
                    time={formatAnyTime(item.visited_at)}
                    userName={item.user_name}
                    formTypeColor={getFormColor(item)}
                    onDelete={() => handleDeleteVisit(item)}
                    onEdit={() =>
                        headerTitle === 'Draft'
                        ? editClick(item, true, getCardTitle(item))
                        : viewClick(item, false)
                    }
                    editBtnTitle={headerTitle === 'Draft'? 'Edit' : 'View'}
                />
            </View>
            )}
            ListEmptyComponent={
            <View style={styles.emptyState}>
                <Text style={styles.emptyText}>No forms found</Text>
            </View>
            }
        />
    </ImageBackground>

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F6FA',
  },

  listBackground: {
    flex: 1,
    width: '100%',
  },

  header: {
    width: '100%',
    aspectRatio: 1.6,
    backgroundColor: '#004ECE',
  },

  headerInner: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 54,
    paddingBottom: 20,
    justifyContent: 'space-between',
  },

  backButton: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.16)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  headerContent: {
    alignItems: 'flex-start',
  },

  textGroup: {
    width: '100%',
  },

  title: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '800',
    marginTop: 10,
    color: '#FFFFFF',
  },

  subtitle: {
    marginTop: 4,
    fontSize: 15,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.78)',
  },

  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
    marginBottom: 15, 
  },

  actionButton: {
    height: 46,
    width: 180,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  actionText: {
    marginLeft: 8,
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },

listContent: {
  paddingHorizontal: 20,
  paddingTop: 18,
  paddingBottom: 32,
},

cardWrapper: {
  marginVertical: 0,
},

emptyState: {
  paddingTop: 60,
  alignItems: 'center',
},

emptyText: {
  fontSize: 15,
  fontWeight: '600',
  color: '#6B7280',
},
});